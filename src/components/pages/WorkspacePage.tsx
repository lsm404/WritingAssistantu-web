import { useEffect, useRef, type ChangeEvent } from "react";
import {
  Button,
  Input,
  Popconfirm,
  Popover,
  Select,
  Space,
  Spin,
  Tooltip,
} from "antd";
import {
  BgColorsOutlined,
  BulbOutlined,
  BoldOutlined,
  CopyOutlined,
  DeleteOutlined,
  EyeOutlined,
  FileTextOutlined,
  FontColorsOutlined,
  FontSizeOutlined,
  ItalicOutlined,
  LoadingOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  OrderedListOutlined,
  PictureOutlined,
  ReloadOutlined,
  UnderlineOutlined,
  UnorderedListOutlined,
} from "@ant-design/icons";
import type { GeneratePayload, WechatAccount } from "../../lib/types";
import {
  lengthOptions,
  parseWorkspaceOptionalEnum,
  parseWorkspaceOptionalImageCount,
  WORKSPACE_TOPIC_MAX_CHARS,
  workspaceOptionalEnumValue,
  workspaceOptionalImageCountValue,
  type PromptSlot,
} from "../../lib/app-ui";


const { TextArea } = Input;

const editorTextColors = [
  "#1f2937",
  "#ef4444",
  "#f59e0b",
  "#10b981",
  "#2563eb",
  "#7c3aed",
];
const editorHighlightColors = [
  "#fef3c7",
  "#dcfce7",
  "#dbeafe",
  "#ede9fe",
  "#fee2e2",
  "#f3f4f6",
];
const editorFontSizes = [
  { label: "小", value: "14px" },
  { label: "默认", value: "16px" },
  { label: "中", value: "18px" },
  { label: "大", value: "20px" },
  { label: "特大", value: "24px" },
];
const EDITOR_IMAGE_MAX_SIDE = 1280;
const EDITOR_IMAGE_TARGET_BYTES = 900 * 1024;

function escapeHtml(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function restoreSafeEditorMarkup(html: string) {
  return html
    .replace(/&lt;(\/?u)&gt;/g, "<$1>")
    .replace(/&lt;br\s*\/?&gt;/gi, "<br />")
    .replace(
      /&lt;span\s+style=&quot;((?:color|background-color):#[0-9a-fA-F]{3,6}|font-size:(?:14|16|18|20|24)px)&quot;&gt;([\s\S]*?)&lt;\/span&gt;/g,
      '<span style="$1">$2</span>'
    );
}

function renderInlineEditorMarkdown(text: string) {
  let html = restoreSafeEditorMarkup(escapeHtml(text));
  html = html.replace(/\n/g, "<br />");
  html = html.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_match, alt, src) => {
    const safeAlt = escapeHtml(String(alt || "").trim());
    const safeSrc = String(src || "").trim();
    return `<img src="${safeSrc}" alt="${safeAlt}" />`;
  });
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_match, label, href) => {
    const safeHref = String(href || "").trim();
    return `<a href="${safeHref}">${escapeHtml(
      String(label || "").trim()
    )}</a>`;
  });
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/__([^_]+)__/g, "<strong>$1</strong>");
  html = html.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, "<em>$1</em>");
  html = html.replace(/(?<!_)_([^_\n]+)_(?!_)/g, "<em>$1</em>");
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
  return html;
}

function markdownToEditorHtml(markdown: string) {
  const lines = String(markdown || "")
    .replace(/\r\n/g, "\n")
    .split("\n");
  const html: string[] = [];
  let paragraph: string[] = [];
  let listItems: string[] = [];
  let listTag: "ul" | "ol" | null = null;

  const flushParagraph = () => {
    if (!paragraph.length) return;
    html.push(`<p>${renderInlineEditorMarkdown(paragraph.join("\n"))}</p>`);
    paragraph = [];
  };

  const flushList = () => {
    if (!listTag || !listItems.length) return;
    html.push(
      `<${listTag}>${listItems
        .map((item) => `<li>${renderInlineEditorMarkdown(item)}</li>`)
        .join("")}</${listTag}>`
    );
    listItems = [];
    listTag = null;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }

    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      flushParagraph();
      flushList();
      const level = Math.min(headingMatch[1].length, 6);
      html.push(
        `<h${level}>${renderInlineEditorMarkdown(
          headingMatch[2].trim()
        )}</h${level}>`
      );
      continue;
    }

    const ulMatch = line.match(/^[-*]\s+(.+)$/);
    if (ulMatch) {
      flushParagraph();
      if (listTag && listTag !== "ul") flushList();
      listTag = "ul";
      listItems.push(ulMatch[1].trim());
      continue;
    }

    const olMatch = line.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      flushParagraph();
      if (listTag && listTag !== "ol") flushList();
      listTag = "ol";
      listItems.push(olMatch[1].trim());
      continue;
    }

    if (/^!\[[^\]]*]\([^)]+\)$/.test(line)) {
      flushParagraph();
      flushList();
      html.push(renderInlineEditorMarkdown(line));
      continue;
    }

    flushList();
    paragraph.push(line);
  }

  flushParagraph();
  flushList();
  return html.join("");
}

function normalizeCssColor(value: string) {
  const trimmed = value.trim();
  const hex = trimmed.match(/^#[0-9a-fA-F]{3,6}$/);
  if (hex) return trimmed;

  const rgb = trimmed.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (!rgb) return "";

  return [rgb[1], rgb[2], rgb[3]]
    .map((part) => Number(part).toString(16).padStart(2, "0"))
    .join("")
    .replace(/^/, "#");
}

function getSafeEditorStyle(element: HTMLElement) {
  const fontSize = element.style.fontSize.trim();
  if (/^(14|16|18|20|24)px$/.test(fontSize)) return `font-size:${fontSize}`;

  const color = normalizeCssColor(element.style.color);
  if (color) return `color:${color}`;

  const backgroundColor = normalizeCssColor(element.style.backgroundColor);
  if (backgroundColor) return `background-color:${backgroundColor}`;

  return "";
}

function editorNodeToMarkdown(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE)
    return (node.textContent || "").replace(/<br\s*\/?>/gi, "\n");
  if (!(node instanceof HTMLElement)) return "";

  const children = Array.from(node.childNodes)
    .map(editorNodeToMarkdown)
    .join("");
  const tag = node.tagName.toLowerCase();

  if (tag === "br") return "\n";
  if (tag === "strong" || tag === "b") return children.trim() ? `**${children}**` : "";
  if (tag === "em" || tag === "i") return children.trim() ? `*${children}*` : "";
  if (tag === "u") return children.trim() ? `<u>${children}</u>` : "";
  if (tag === "span") {
    const safeStyle = getSafeEditorStyle(node);
    return safeStyle
      ? `<span style="${safeStyle}">${children}</span>`
      : children;
  }
  if (tag === "a") {
    const href = node.getAttribute("href") || "";
    return href ? `[${children}](${href})` : children;
  }
  if (tag === "img") {
    const src = node.getAttribute("src") || "";
    const alt = node.getAttribute("alt") || "配图";
    return src ? `![${alt}](${src})` : "";
  }
  if (tag === "code") return children.trim() ? `\`${children}\`` : "";

  return children;
}

function editorHtmlToMarkdown(root: HTMLElement) {
  const blocks: string[] = [];

  Array.from(root.childNodes).forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = (node.textContent || "").trim();
      if (text) blocks.push(text);
      return;
    }
    if (!(node instanceof HTMLElement)) return;

    const tag = node.tagName.toLowerCase();
    if (/^h[1-6]$/.test(tag)) {
      const level = Number(tag.slice(1));
      const text = editorNodeToMarkdown(node).trim();
      if (text) blocks.push(`${"#".repeat(level)} ${text}`);
      return;
    }
    if (tag === "ul" || tag === "ol") {
      const items = Array.from(node.children)
        .filter((child) => child.tagName.toLowerCase() === "li")
        .map((child, index) => {
          const text = editorNodeToMarkdown(child).trim();
          return tag === "ol" ? `${index + 1}. ${text}` : `- ${text}`;
        })
        .filter(Boolean);
      if (items.length) blocks.push(items.join("\n"));
      return;
    }
    if (tag === "img") {
      blocks.push(editorNodeToMarkdown(node));
      return;
    }

    const text = editorNodeToMarkdown(node).trim();
    if (text) blocks.push(text);
  });

  return blocks
    .join("\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function normalizeEditorMarkdown(markdown: string) {
  return String(markdown || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === "string"
        ? resolve(reader.result)
        : reject(new Error("IMAGE_READ_FAILED"));
    reader.onerror = () =>
      reject(reader.error ?? new Error("IMAGE_READ_FAILED"));
    reader.readAsDataURL(file);
  });
}

async function compressEditorImage(file: File) {
  if (file.type === "image/gif") {
    return readFileAsDataUrl(file);
  }

  const sourceUrl = await readFileAsDataUrl(file);
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("IMAGE_LOAD_FAILED"));
    img.src = sourceUrl;
  });

  const scale = Math.min(
    1,
    EDITOR_IMAGE_MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight)
  );
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return sourceUrl;

  context.drawImage(image, 0, 0, width, height);
  const qualities = [0.82, 0.72, 0.62, 0.52];
  let output = canvas.toDataURL("image/jpeg", qualities[0]);
  for (const quality of qualities.slice(1)) {
    if (Math.ceil((output.length * 3) / 4) <= EDITOR_IMAGE_TARGET_BYTES) break;
    output = canvas.toDataURL("image/jpeg", quality);
  }
  return output;
}

type Props = {
  articleDraft: GeneratePayload;
  resultMarkdown: string;
  settingsCollapsed: boolean;
  isGenerating?: boolean;
  isGeneratingImages?: boolean;
  isSendingDraft?: boolean;
  showImageCountSelector?: boolean;
  imageCountOptions: Array<{ label: string; value: string | number }>;
  styleOptions: Array<{ label: string; value: string }>;
  rewriteGoalOptions: Array<{ label: string; value: string }>;
  referenceFocusOptions: Array<{ label: string; value: string }>;
  referenceLevelOptions: Array<{ label: string; value: string }>;
  accounts: WechatAccount[];
  activeAccountId: string;
  onAccountChange: (id: string) => void;
  promptSlots: PromptSlot[];
  activePromptId: string;
  onPromptChange: (id: string) => void;
  onToggleSettings: () => void;
  onArticleFieldChange: <K extends keyof GeneratePayload>(
    key: K,
    value: GeneratePayload[K]
  ) => void;
  onResultMarkdownChange: (value: string) => void;
  onSourceFilePick: () => void;
  onCopyMarkdown: () => void;
  onClearResult: () => void;
  onPreview: () => void;
  onRegenerateArticle: () => void;
};

export function WorkspacePage({
  articleDraft,
  resultMarkdown,
  settingsCollapsed,
  isGenerating = false,
  isGeneratingImages = false,
  isSendingDraft = false,
  showImageCountSelector = true,
  imageCountOptions,
  rewriteGoalOptions,
  referenceFocusOptions,
  referenceLevelOptions,
  accounts,
  activeAccountId,
  onAccountChange,
  promptSlots,
  activePromptId,
  onPromptChange,
  onToggleSettings,
  onArticleFieldChange,
  onResultMarkdownChange,
  onSourceFilePick,
  onCopyMarkdown,
  onClearResult,
  onPreview,
  onRegenerateArticle,
}: Props) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const imageFileInputRef = useRef<HTMLInputElement | null>(null);
  const lastEditorMarkdownRef = useRef("");
  const savedImageRangeRef = useRef<Range | null>(null);

  useEffect(() => {
    const normalizedMarkdown = normalizeEditorMarkdown(resultMarkdown);
    if (
      !editorRef.current ||
      normalizedMarkdown === lastEditorMarkdownRef.current
    )
      return;
    editorRef.current.innerHTML = markdownToEditorHtml(normalizedMarkdown);
    lastEditorMarkdownRef.current = normalizedMarkdown;
  }, [resultMarkdown]);

  const syncEditorMarkdown = () => {
    if (!editorRef.current) return;
    const nextMarkdown = normalizeEditorMarkdown(
      editorHtmlToMarkdown(editorRef.current)
    );
    lastEditorMarkdownRef.current = nextMarkdown;
    onResultMarkdownChange(nextMarkdown);
  };

  const focusEditor = () => {
    editorRef.current?.focus();
  };

  const runEditorCommand = (command: string, value?: string) => {
    focusEditor();
    document.execCommand(command, false, value);
    syncEditorMarkdown();
  };

  const saveEditorSelection = () => {
    const selection = window.getSelection();
    if (!selection?.rangeCount || !editorRef.current) return;
    const range = selection.getRangeAt(0);
    if (editorRef.current.contains(range.commonAncestorContainer)) {
      savedImageRangeRef.current = range.cloneRange();
    }
  };

  const getSelectionContainer = () => {
    const selection = window.getSelection();
    if (!selection?.rangeCount || !editorRef.current) return null;
    const node = selection.anchorNode;
    if (!node || !editorRef.current.contains(node)) return null;
    return node.nodeType === Node.TEXT_NODE
      ? node.parentElement
      : node instanceof HTMLElement
      ? node
      : null;
  };

  const getSelectionBlockTag = () => {
    let element = getSelectionContainer();
    while (element && element !== editorRef.current) {
      if (/^H[1-6]$|^P$|^LI$/u.test(element.tagName)) return element.tagName;
      element = element.parentElement;
    }
    return "";
  };

  const toggleHeading = (level: 1 | 2 | 3 | 4) => {
    focusEditor();
    const selection = window.getSelection();
    if (!selection?.rangeCount || !editorRef.current) return;

    const nextTagFor = (element: HTMLElement) =>
      element.tagName === `H${level}` ? "p" : `h${level}`;
    const replaceBlockTag = (element: HTMLElement, nextTag: string) => {
      const replacement = document.createElement(nextTag);
      replacement.innerHTML = element.innerHTML;
      element.replaceWith(replacement);
      return replacement;
    };

    const range = selection.getRangeAt(0);
    if (!editorRef.current.contains(range.commonAncestorContainer)) return;

    const selectedBlocks = Array.from(editorRef.current.children).filter(
      (child): child is HTMLElement => {
        if (!(child instanceof HTMLElement) || child.tagName === "IMG")
          return false;
        if (!/^H[1-6]$|^P$|^UL$|^OL$/u.test(child.tagName)) return false;
        try {
          return range.intersectsNode(child);
        } catch {
          return false;
        }
      }
    );

    if (!range.collapsed && selectedBlocks.length) {
      const convertedBlocks = selectedBlocks.map((block) => {
        if (block.tagName === "UL" || block.tagName === "OL") return block;
        return replaceBlockTag(block, nextTagFor(block));
      });
      const firstConverted =
        convertedBlocks.find(
          (block) => block.tagName !== "UL" && block.tagName !== "OL"
        ) || convertedBlocks[0];
      selection.removeAllRanges();
      const nextRange = document.createRange();
      nextRange.selectNodeContents(firstConverted);
      selection.addRange(nextRange);
      syncEditorMarkdown();
      return;
    }

    const blockTag = getSelectionBlockTag();
    let element = getSelectionContainer();
    while (
      element &&
      element !== editorRef.current &&
      !/^H[1-6]$|^P$|^LI$/u.test(element.tagName)
    ) {
      element = element.parentElement;
    }

    const target = element && element !== editorRef.current ? element : null;
    if (target && target.tagName !== "LI") {
      const replacement = replaceBlockTag(target, nextTagFor(target));
      selection.removeAllRanges();
      const nextRange = document.createRange();
      nextRange.selectNodeContents(replacement);
      selection.addRange(nextRange);
      syncEditorMarkdown();
      return;
    }

    runEditorCommand(
      "formatBlock",
      blockTag === `H${level}` ? "p" : `h${level}`
    );
  };

  const toggleColorSelection = (
    type: "color" | "background-color",
    color: string
  ) => {
    applySpanStyle(`${type}:${color}`);
  };

  const toggleFontSizeSelection = (fontSize: string) => {
    applySpanStyle(`font-size:${fontSize}`);
  };

  const applySpanStyle = (styleValue: string) => {
    focusEditor();
    const selection = window.getSelection();
    if (!selection?.rangeCount || !editorRef.current) return;

    const savedRange = savedImageRangeRef.current;
    if (
      savedRange &&
      editorRef.current.contains(savedRange.commonAncestorContainer)
    ) {
      selection.removeAllRanges();
      selection.addRange(savedRange);
    }

    const range = selection.getRangeAt(0);
    if (!editorRef.current.contains(range.commonAncestorContainer)) return;
    if (range.collapsed) return;

    const selectedElement = getSelectionContainer();
    const existingSpan = selectedElement?.closest("span");
    if (
      existingSpan &&
      editorRef.current.contains(existingSpan) &&
      getSafeEditorStyle(existingSpan) === styleValue
    ) {
      const parent = existingSpan.parentNode;
      while (existingSpan.firstChild)
        parent?.insertBefore(existingSpan.firstChild, existingSpan);
      parent?.removeChild(existingSpan);
      syncEditorMarkdown();
      return;
    }

    const span = document.createElement("span");
    const [styleName, styleVal] = styleValue.split(":");
    span.setAttribute("style", styleValue);
    span.style.setProperty(styleName, styleVal);

    span.appendChild(range.extractContents());
    range.insertNode(span);
    selection.removeAllRanges();
    const nextRange = document.createRange();
    nextRange.selectNodeContents(span);
    selection.addRange(nextRange);

    savedImageRangeRef.current = null;
    syncEditorMarkdown();
  };

  const insertImageAtCursor = (imageSrc: string) => {
    if (!editorRef.current) return;

    const img = document.createElement("img");
    img.src = imageSrc;
    img.alt = "配图";

    focusEditor();
    const selection = window.getSelection();
    const range = savedImageRangeRef.current;

    if (range && editorRef.current.contains(range.commonAncestorContainer)) {
      selection?.removeAllRanges();
      selection?.addRange(range);
      range.deleteContents();
      range.insertNode(img);
      range.setStartAfter(img);
      range.collapse(true);
      selection?.removeAllRanges();
      selection?.addRange(range);
    } else {
      editorRef.current.appendChild(img);
    }

    savedImageRangeRef.current = null;
    syncEditorMarkdown();
  };

  const handleImageFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) return;

    void compressEditorImage(file)
      .then(insertImageAtCursor)
      .catch(() => undefined);
  };

  const editorDisabled = isGenerating || isSendingDraft;

  return (
    <div className="workspace-page">
      <div className="workspace-tip-outer">
        <div className="workspace-tip-banner" role="note">
          <BulbOutlined className="workspace-tip-icon" aria-hidden />
          <div className="workspace-tip-copy">
            <p className="workspace-tip-p">
              <strong className="workspace-tip-kicker">AI 辅助创作：</strong>
              <span>
                AI 负责效率，你负责深度。
                在智能底稿上，勾勒你的专属洞见。朱雀AI检测学习速度很快，对抗非一日之功，需做长远计，请相信我们，我们一直在努力。
              </span>
            </p>
          </div>
        </div>
      </div>

      <div
        className={`panels-row${
          showImageCountSelector ? "" : " panels-row--text-only"
        }`}
      >
        <section
          className={`settings-panel${
            settingsCollapsed ? " settings-panel--collapsed" : ""
          }`}
        >
          <div className="ui-card">
            <div
              className={`card-header${
                settingsCollapsed ? " card-header--icon-only" : ""
              }`}
            >
              {!settingsCollapsed ? (
                <>
                  <span className="card-title">创作设置</span>
                  <Button
                    type="text"
                    size="small"
                    icon={<MenuFoldOutlined />}
                    onClick={onToggleSettings}
                  >
                    收起
                  </Button>
                </>
              ) : (
                <Button
                  type="text"
                  size="small"
                  className="settings-panel-expand-trigger"
                  icon={<MenuUnfoldOutlined />}
                  onClick={onToggleSettings}
                  aria-label="展开创作设置"
                  title="展开创作设置"
                />
              )}
            </div>

            {!settingsCollapsed ? (
              <div className="form-section">
                <div className="form-item">
                  <div className="form-item-label">创作模式</div>
                  {/* <Radio.Group
                    className="mode-radio-group"
                    value={articleDraft.creationMode}
                    onChange={(event) => onArticleFieldChange("creationMode", event.target.value)}
                    buttonStyle="solid"
                  >
                    <Radio.Button value="synthesized">原创生成</Radio.Button>
                    <Radio.Button value="rewrite">参考改写</Radio.Button>
                  </Radio.Group> */}
                </div>

                <div className="form-item">
                  <div className="form-item-label">
                    主题
                    <span className="required-star">*</span>
                  </div>
                  <TextArea
                    className="topic-textarea"
                    placeholder="输入文章主题或核心观点"
                    value={articleDraft.topic}
                    onChange={(event) =>
                      onArticleFieldChange(
                        "topic",
                        event.target.value.slice(0, WORKSPACE_TOPIC_MAX_CHARS)
                      )
                    }
                    maxLength={WORKSPACE_TOPIC_MAX_CHARS}
                    autoSize={{ minRows: 1 }}
                  />
                  <div className="input-counter input-counter--right">
                    {articleDraft.topic.length}/{WORKSPACE_TOPIC_MAX_CHARS}
                  </div>
                </div>

                <div className="form-item">
                  <div className="form-item-label">公众号</div>
                  <Select
                    placeholder={
                      accounts.length
                        ? "选择公众号"
                        : "请先在「公众号」页添加配置"
                    }
                    value={
                      accounts.some((a) => a.id === activeAccountId)
                        ? activeAccountId
                        : undefined
                    }
                    onChange={onAccountChange}
                    options={accounts.map((a) => ({
                      label: a.name,
                      value: a.id,
                    }))}
                  />
                </div>
                <div className="form-item">
                  <div className="form-item-label">字数</div>
                  <Select
                    value={articleDraft.length}
                    onChange={(value) => onArticleFieldChange("length", value)}
                    options={lengthOptions}
                  />
                </div>

                <div className="form-item">
                  <div className="form-item-label">提示词</div>
                  <Select
                    placeholder="选择提示词模板"
                    value={
                      promptSlots.some((s) => s.id === activePromptId)
                        ? activePromptId
                        : undefined
                    }
                    onChange={onPromptChange}
                    options={promptSlots.map((s) => ({
                      label: s.name,
                      value: s.id,
                    }))}
                  />
                  <div
                    className="helper-text"
                    style={{ marginTop: 6, lineHeight: 1.7 }}
                  >
                    温馨提示：黄色疑似AI特征不影响使用哦！切换下面的提示词可能会有不一样的效果！
                    <div>
                      通用模板：口语化更强；经典模板：使用 AIGC
                      升级前的逻辑，风格更加稳重。
                    </div>
                    {/* <div>经典模板：使用 AIGC 升级前的逻辑，基本也不会有AI特征，疑似AI占比强，但是风格更加稳重，</div> */}
                  </div>
                </div>
                {showImageCountSelector ? (
                  <div className="form-item">
                    <div className="form-item-label">
                      {"\u914d\u56fe\u6570\u91cf"}
                    </div>
                    <Select
                      value={workspaceOptionalImageCountValue(
                        articleDraft.imageCount
                      )}
                      onChange={(value) =>
                        onArticleFieldChange(
                          "imageCount",
                          parseWorkspaceOptionalImageCount(value)
                        )
                      }
                      options={imageCountOptions}
                    />
                  </div>
                ) : null}

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: "14px",
                    marginTop: "4px",
                  }}
                >
                  {/* <div className="form-item">
                    <div className="form-item-label">模式</div>
                    <Select
                      value={workspaceOptionalEnumValue(articleDraft.mode)}
                      onChange={(value) =>
                        onArticleFieldChange(
                          "mode",
                          parseWorkspaceOptionalEnum<NonNullable<GeneratePayload["mode"]>>(value),
                        )
                      }
                      options={modeOptions}
                    />
                  </div> */}
                  {showImageCountSelector &&
                    (articleDraft.imageCount ?? 0) > 0 && (
                      <div
                        className="form-item"
                        style={{ gridColumn: "span 2" }}
                      >
                        <div className="form-item-label">图片要求</div>
                        <Input
                          placeholder="可选，例如：极简画风、商务科技感、温暖治愈等"
                          value={articleDraft.imagePrompt}
                          onChange={(e) =>
                            onArticleFieldChange("imagePrompt", e.target.value)
                          }
                        />
                      </div>
                    )}
                </div>

                {articleDraft.creationMode === "rewrite" ? (
                  <>
                    <div className="form-row">
                      <div className="form-item">
                        <div className="form-item-label">改写目标</div>
                        <Select
                          value={workspaceOptionalEnumValue(
                            articleDraft.rewriteGoal
                          )}
                          onChange={(value) =>
                            onArticleFieldChange(
                              "rewriteGoal",
                              parseWorkspaceOptionalEnum<
                                NonNullable<GeneratePayload["rewriteGoal"]>
                              >(value)
                            )
                          }
                          options={rewriteGoalOptions}
                        />
                      </div>
                      <div className="form-item">
                        <div className="form-item-label">参考重点</div>
                        <Select
                          value={workspaceOptionalEnumValue(
                            articleDraft.referenceFocus
                          )}
                          onChange={(value) =>
                            onArticleFieldChange(
                              "referenceFocus",
                              parseWorkspaceOptionalEnum<
                                NonNullable<GeneratePayload["referenceFocus"]>
                              >(value)
                            )
                          }
                          options={referenceFocusOptions}
                        />
                      </div>
                      <div className="form-item">
                        <div className="form-item-label">参考强度</div>
                        <Select
                          value={workspaceOptionalEnumValue(
                            articleDraft.referenceLevel
                          )}
                          onChange={(value) =>
                            onArticleFieldChange(
                              "referenceLevel",
                              parseWorkspaceOptionalEnum<
                                NonNullable<GeneratePayload["referenceLevel"]>
                              >(value)
                            )
                          }
                          options={referenceLevelOptions}
                        />
                      </div>
                    </div>

                    <div className="form-item">
                      <div className="form-item-label">参考文章</div>
                      <TextArea
                        value={articleDraft.sourceArticle}
                        onChange={(event) =>
                          onArticleFieldChange(
                            "sourceArticle",
                            event.target.value.slice(0, 5000)
                          )
                        }
                        autoSize={{ minRows: 8, maxRows: 12 }}
                        placeholder="粘贴参考文章、链接摘要，或导入文本文件"
                        maxLength={5000}
                      />
                      <div className="helper-row">
                        <span className="helper-text">
                          {(articleDraft.sourceArticle ?? "").length}/5000
                        </span>
                        <Button
                          onClick={onSourceFilePick}
                          icon={<FileTextOutlined />}
                        >
                          导入文件
                        </Button>
                      </div>
                    </div>
                  </>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>

        <section className="results-panel">
          <div className="ui-card results-card">
            <div className="card-title-plain">生成结果</div>

            <div
              className="article-content-area"
              style={{ position: "relative" }}
            >
              <div className="editor-toolbar" aria-label="编辑工具栏">
                <Tooltip title="一级标题">
                  <Button
                    size="small"
                    type="text"
                    disabled={editorDisabled}
                    onClick={() => toggleHeading(1)}
                  >
                    H1
                  </Button>
                </Tooltip>
                <Tooltip title="二级标题">
                  <Button
                    size="small"
                    type="text"
                    disabled={editorDisabled}
                    onClick={() => toggleHeading(2)}
                  >
                    H2
                  </Button>
                </Tooltip>
                <Tooltip title="三级标题">
                  <Button
                    size="small"
                    type="text"
                    disabled={editorDisabled}
                    onClick={() => toggleHeading(3)}
                  >
                    H3
                  </Button>
                </Tooltip>
                <Tooltip title="四级标题">
                  <Button
                    size="small"
                    type="text"
                    disabled={editorDisabled}
                    onClick={() => toggleHeading(4)}
                  >
                    H4
                  </Button>
                </Tooltip>
                <Tooltip title="加粗">
                  <Button
                    size="small"
                    type="text"
                    icon={<BoldOutlined />}
                    disabled={editorDisabled}
                    onClick={() => runEditorCommand("bold")}
                  />
                </Tooltip>
                <Tooltip title="斜体">
                  <Button
                    size="small"
                    type="text"
                    icon={<ItalicOutlined />}
                    disabled={editorDisabled}
                    onClick={() => runEditorCommand("italic")}
                  />
                </Tooltip>
                <Tooltip title="下划线">
                  <Button
                    size="small"
                    type="text"
                    icon={<UnderlineOutlined />}
                    disabled={editorDisabled}
                    onClick={() => runEditorCommand("underline")}
                  />
                </Tooltip>
                <Popover
                  content={
                    <div className="editor-color-palette">
                      {editorTextColors.map((color) => (
                        <button
                          key={`color-${color}`}
                          type="button"
                          className="editor-color-swatch"
                          style={{ background: color }}
                          aria-label={`文字颜色 ${color}`}
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => toggleColorSelection("color", color)}
                        />
                      ))}
                    </div>
                  }
                  trigger="click"
                  placement="bottom"
                  arrow={false}
                >
                  <Button
                    size="small"
                    type="text"
                    icon={<FontColorsOutlined />}
                    disabled={editorDisabled}
                    title="文字颜色"
                    onMouseDown={saveEditorSelection}
                  />
                </Popover>
                <Popover
                  content={
                    <div className="editor-color-palette">
                      {editorHighlightColors.map((color) => (
                        <button
                          key={`background-${color}`}
                          type="button"
                          className="editor-color-swatch"
                          style={{ background: color }}
                          aria-label={`背景颜色 ${color}`}
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() =>
                            toggleColorSelection("background-color", color)
                          }
                        />
                      ))}
                    </div>
                  }
                  trigger="click"
                  placement="bottom"
                  arrow={false}
                >
                  <Button
                    size="small"
                    type="text"
                    icon={<BgColorsOutlined />}
                    disabled={editorDisabled}
                    title="背景颜色"
                    onMouseDown={saveEditorSelection}
                  />
                </Popover>
                <Popover
                  content={
                    <div className="editor-font-size-palette">
                      {editorFontSizes.map((size) => (
                        <button
                          key={size.value}
                          type="button"
                          className="editor-font-size-option"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => toggleFontSizeSelection(size.value)}
                        >
                          {size.label}
                        </button>
                      ))}
                    </div>
                  }
                  trigger="click"
                  placement="bottom"
                  arrow={false}
                >
                  <Button
                    size="small"
                    type="text"
                    icon={<FontSizeOutlined />}
                    disabled={editorDisabled}
                    title="字体大小"
                    onMouseDown={saveEditorSelection}
                  />
                </Popover>
                <Tooltip title="无序列表">
                  <Button
                    size="small"
                    type="text"
                    icon={<UnorderedListOutlined />}
                    disabled={editorDisabled}
                    onClick={() => runEditorCommand("insertUnorderedList")}
                  />
                </Tooltip>
                <Tooltip title="有序列表">
                  <Button
                    size="small"
                    type="text"
                    icon={<OrderedListOutlined />}
                    disabled={editorDisabled}
                    onClick={() => runEditorCommand("insertOrderedList")}
                  />
                </Tooltip>
                <Tooltip title="上传图片">
                  <Button
                    size="small"
                    type="text"
                    icon={<PictureOutlined />}
                    disabled={editorDisabled}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      saveEditorSelection();
                    }}
                    onClick={() => imageFileInputRef.current?.click()}
                  />
                </Tooltip>
              </div>
              <input
                ref={imageFileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/jpg,image/webp,image/gif"
                style={{ display: "none" }}
                onChange={handleImageFileChange}
              />
              {isGenerating && (
                <div className="image-gen-overlay">
                  <Spin
                    indicator={
                      <LoadingOutlined
                        style={{
                          fontSize: 38,
                          color: "rgba(255,255,255,0.92)",
                        }}
                        spin
                      />
                    }
                  />
                  <span className="image-gen-overlay-text">
                    正在生成文章...
                  </span>
                </div>
              )}
              <div
                ref={editorRef}
                className="editor-textarea editor-rich-content"
                contentEditable={!editorDisabled}
                data-placeholder={isGenerating ? "" : "文章内容会在这里生成..."}
                onInput={syncEditorMarkdown}
                onKeyUp={saveEditorSelection}
                onMouseUp={saveEditorSelection}
                suppressContentEditableWarning
              />
              {isGeneratingImages && (
                <div className="image-gen-overlay">
                  <Spin
                    indicator={
                      <LoadingOutlined
                        style={{
                          fontSize: 38,
                          color: "rgba(255,255,255,0.92)",
                        }}
                        spin
                      />
                    }
                  />
                  <span className="image-gen-overlay-text">
                    <PictureOutlined style={{ marginRight: 6 }} />
                    正在生成配图...
                  </span>
                </div>
              )}
              {isSendingDraft && (
                <div className="result-loading-overlay">
                  <div className="result-loading-inner">
                    <Spin
                      indicator={
                        <LoadingOutlined
                          style={{ fontSize: 32, color: "#5aa978" }}
                          spin
                        />
                      }
                    />
                    <span className="result-loading-text">
                      正在发送到草稿箱...
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="results-footer">
              <Space className="results-footer-left">
                <Button
                  size="small"
                  icon={<EyeOutlined />}
                  onClick={onPreview}
                  disabled={
                    isGenerating || isSendingDraft || !resultMarkdown.trim()
                  }
                >
                  预览
                </Button>
                <Button
                  size="small"
                  icon={<CopyOutlined />}
                  onClick={onCopyMarkdown}
                  disabled={isGenerating || isSendingDraft}
                >
                  复制
                </Button>
                <Button
                  size="small"
                  icon={<DeleteOutlined />}
                  danger
                  onClick={onClearResult}
                  disabled={isGenerating || isSendingDraft}
                >
                  清空
                </Button>
                {resultMarkdown.trim() ? (
                  <span className="results-footer-right">
                    <Popconfirm
                      title="去AI味"
                      description="基于当前稿件做发表前质检，优化表达、事实边界和阅读节奏。"
                      okText="开始优化"
                      cancelText="先不"
                      placement="topRight"
                      onConfirm={onRegenerateArticle}
                    >
                      <Button
                        size="small"
                        className="results-footer-retry-btn"
                        icon={<ReloadOutlined />}
                        disabled={isGenerating || isSendingDraft}
                      >
                        去AI味
                      </Button>
                    </Popconfirm>
                  </span>
                ) : null}
              </Space>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
