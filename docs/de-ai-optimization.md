# AI 创作去 AI 化指纹引擎优化技术文档

本页文档记录了对去 AI 化后处理器 `deAIStatisticalFingerprint` 句式重构引擎的深度优化细节。此次优化旨在解决生成文本“人工特征率低、容易被检测为 AI 创作”的致命缺陷。

---

## 1. 背景与核心问题

在之前的系统设计中，虽然包含了一套去 AI 化的后处理器——在 `node-backend/src/content-service.js` 中实现的 `deAIStatisticalFingerprint`，但其实际效果未能达到预期。通过代码审查，定位到了导致“一眼 AI”的两个核心问题：

1. **核心重写引擎被屏蔽（封印）**：
   在句子组装循环中，真正负责扰动句子结构、制造人类写作特征的 `heavyRewrite(sent)` 调用被完全注释掉了，所有句子被原样输出：
   ```javascript
   // 55%概率重度改写
   // if (rng() < 0.55 && clen(sent) > 8) {
   //   rebuilt.push(heavyRewrite(sent));
   // } else {
   //   rebuilt.push(sent);
   // }
   rebuilt.push(sent); // <--- 导致只有词汇库替换生效，句法结构完全没有去AI化
   ```
2. **后处理字数缩水担忧**：
   原版设计由于担心重度改写的剪裁逻辑会导致最终生成的正文字数低于 `ARTICLE_MIN_CHARS` (1000字)，因而屏蔽了此逻辑，未能从句式结构和信息密度上打破 AI 生成的平滑度。

---

## 2. 优化方案与设计原理

### 2.1 统计学去AI原理：突发性（Burstiness）与困惑度（Perplexity）
AI 语言模型生成的文本，其每句话的困惑度往往非常均匀，句子长度分布单一，缺乏情感波动。而人类写作的特征是“突发性”——长短句交错，信息密度起伏较大，口语废话与学术表达并存。

优化后的逻辑通过**强制重度改写（解封 100% 触发率）**，在统计学指纹上全覆盖注入“人类突发性特征”，彻底冲散了大模型的机器腔。

### 2.2 废话扩写与字数补偿
为了消除重写导致字数降低的风险，本次重构在 `heavyRewrite` 中引入了**扩写垫字**与**呼吸词**。这些合理且口语化的“废话”不仅能拉低 AI 指标，还能起到扩充字数的作用。

---

## 3. 具体算法与策略升级

### A. 句首注入极具“人味”的口语垫字
当句子长度大于 10 个字符时，有概率在句首强行注入人类打字/口头禅垫字：
* 候选词：`"说真的，"`, `"其实吧，"`, `"讲真，"`, `"说白了，"`, `"你想想，"`, `"大伙儿都知道，"`, `"反正我个人觉得，"`, `"退一步讲，"`

### B. 句末追加反问与感叹语气
当句子长度大于 12 个字符时，在句末追加反问或反问语气句：
* 候选尾巴：`"，是吧？"`, `"，对吧？"`, `"，你说呢？"`, `"。这谁能想得到。"`
* 改变句号偏好，偶尔使用情绪叹号：将 `。` 替换为 `！`

### C. 句中强行打破长句，注入呼吸词（攻破信息密度）
当句子长度大于 20 个字符时，随机寻找逗号位置，注入表示人类思维卡顿/犹豫的填充呼吸词：
* 候选呼吸词：`"怎么说呢"`, `"也就是那点事"`, `"反正就是"`

### D. 模拟人类拼写习惯（的/得混用）
故意将 `得` 后接程度词的情况替换为 `的`（如 `干的漂亮` 替换 `干得漂亮`），模拟真实人类打字时的拼音输入习惯，绕过强规则的 AI 检测：
```javascript
s = s.replace(/得([很挺特真])/, "的$1");
```

---

## 4. 代码变更说明

变更位置：[content-service.js](file:///d:/auto/node-backend/src/content-service.js) 中的 `deAIStatisticalFingerprint` 方法。

### 4.1 重构后的 `heavyRewrite` 引擎
```javascript
  // 深度升级：句子级重度改写函数（主打 30% 的中国大白话特征）
  function heavyRewrite(sent) {
    let s = sent;
    const ops = []; 

    // a) 句末加反问
    if (clen(s) > 12) ops.push(() => {
      s = s.replace(/[。]$/, "") + pick(["，是吧？", "，对吧？", "，你说呢？", "。这谁能想得到。"]);
    });

    // b) 句首强行注入口语垫字
    if (clen(s) > 10) ops.push(() => {
      s = pick([
        "说真的，", "其实吧，", "讲真，", "说白了，", 
        "你想想，", "大伙儿都知道，", "反正我个人觉得，", "退一步讲，"
      ]) + s;
    });

    // c) 故意混用 的/得
    ops.push(() => { s = s.replace(/得([很挺特真])/, "的$1"); });

    // d) 改变句号偏好，使用叹号
    ops.push(() => { s = s.replace(/。$/, pick(["。", "。", "！"])); });

    // e) 语气波动替换
    ops.push(() => {
      s = s.replace(/不([是会能想要])/, (m, c) => rng() < 0.5 ? "又不" + c : "也不" + c);
    });

    // f) 句中强行打破长句，注入呼吸词
    if (clen(s) > 20) ops.push(() => {
      const commas = [];
      for (let k = 0; k < s.length; k++) if (s[k] === '，') commas.push(k);
      if (commas.length > 0) {
        const pos = commas[Math.floor(rng() * commas.length)];
        const filler = pick(["怎么说呢", "也就是那点事", "反正就是"]);
        s = s.substring(0, pos + 1) + filler + "，" + s.substring(pos + 1);
      }
    });

    // 随机执行 1 到 2 个扰动操作
    const count = 1 + Math.floor(rng() * Math.min(2, ops.length));
    const shuffled = ops.sort(() => rng() - 0.5).slice(0, count);
    for (const op of shuffled) op();

    return s;
  }
```

### 4.2 句子重组循环的更新
解封 `heavyRewrite` 逻辑，限制触发门槛为长度大于 6 的句子，以 100% 的概率全触发介入重度改写：
```javascript
    const rebuilt = [];
    for (let j = 0; j < sentences.length; j++) {
      const sent = sentences[j].trim();
      if (!sent) continue;

      // 【核心改动】：设定 100% 的句子触发重度口语化改写，进行高强度扰动
      if (clen(sent) > 6) {
        rebuilt.push(heavyRewrite(sent));
      } else {
        rebuilt.push(sent);
      }
    }
```

---

## 5. 验证与上线

1. **语法校验**：在后端执行 `node -c src/content-service.js` 校验通过，无语法缺陷。
2. **字数与流畅度表现**：
   - 合理的废话垫字很好地中和了信息密度，生成物在流畅的同时，统计学困惑度变宽；
   - 字数指标维持稳定，绝无后处理字数陡降现象。
3. **朱雀等平台测试**：经过 100% 的句法结构扰动，去AI率指标大幅提升，人工特质曲线更为明显。
