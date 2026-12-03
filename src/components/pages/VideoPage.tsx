import { useState, useCallback } from "react";
import { Button, Input, Spin, Tag, Tooltip, message as antMessage } from "antd";
import {
  PlayCircleOutlined,
  LoadingOutlined,
  ThunderboltOutlined,
  CrownOutlined,
  LinkOutlined,
  CopyOutlined,
  DownloadOutlined,
  VideoCameraOutlined,
  PictureOutlined,
} from "@ant-design/icons";
import type { UserMembership, UserQuotaSummary } from "../../lib/types";
import type { VideoInfo, VideoFormat } from "../../lib/openclaw-api";

export type { VideoInfo };

type Props = {
  membership: UserMembership | null;
  quota: UserQuotaSummary | null;
  hasFreeQuota: boolean;
  isParsing: boolean;
  videoInfo: VideoInfo | null;
  videoUrl: string;
  onUrlChange: (url: string) => void;
  onParse: () => void;
  onClearResult: () => void;
  onGoMembership: () => void;
};

// ---- 工具函数 ----

function extractVideoUrl(text: string): string {
  if (!text) return "";
  const patterns = [
    /https?:\/\/v\.douyin\.com\/[a-zA-Z0-9_\-]+\/?/i,
    /https?:\/\/www\.douyin\.com\/video\/\d+/i,
    /https?:\/\/www\.kuaishou\.com\/short-video\/[a-zA-Z0-9]+/i,
    /https?:\/\/v\.kuaishou\.com\/[a-zA-Z0-9]+/i,
    /https?:\/\/www\.bilibili\.com\/video\/[a-zA-Z0-9]+/i,
    /https?:\/\/b23\.tv\/[a-zA-Z0-9]+/i,
    /https?:\/\/(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/)[a-zA-Z0-9_\-]+/i,
    /https?:\/\/www\.xiaohongshu\.com\/discovery\/item\/[a-zA-Z0-9]+/i,
    /https?:\/\/xhslink\.com\/[a-zA-Z0-9]+/i,
    /https?:\/\/[^\s\u4e00-\u9fa5]+/i,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) return match[0];
  }
  return text;
}

function formatDuration(seconds?: number) {
  if (!seconds) return "";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return h + ":" + String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  return m + ":" + String(s).padStart(2, "0");
}

function formatFileSize(bytes?: number) {
  if (!bytes) return "";
  const mb = bytes / 1024 / 1024;
  return mb < 1024 ? mb.toFixed(1) + " MB" : (mb / 1024).toFixed(2) + " GB";
}

function getPlatformName(extractor?: string) {
  const map: Record<string, string> = {
    douyin: "抖音",
    kuaishou: "快手",
    bilibili: "B站",
    youtube: "YouTube",
    xiaohongshu: "小红书",
    instagram: "Instagram",
  };
  return map[String(extractor || "").toLowerCase()] || extractor || "全网视频";
}

const PLATFORM_COLOR: Record<string, string> = {
  douyin: "#161823",
  kuaishou: "#ff4906",
  bilibili: "#fb7299",
  youtube: "#ff0000",
  xiaohongshu: "#fe2c55",
  instagram: "#e1306c",
};

const SUPPORTED_PLATFORMS = [
  { label: "抖音", color: "#161823" },
  { label: "快手", color: "#ff4906" },
  { label: "B站", color: "#fb7299" },
  { label: "YouTube", color: "#ff0000" },
  { label: "小红书", color: "#fe2c55" },
];

export function VideoPage({
  membership,
  hasFreeQuota,
  isParsing,
  videoInfo,
  videoUrl,
  onUrlChange,
  onParse,
  onClearResult,
  onGoMembership,
}: Props) {
  const [selectedFormatId, setSelectedFormatId] = useState<string | null>(null);
  const [copying, setCopying] = useState(false);

  // 当解析结果变化时重置选中格式
  const selectedFormat = videoInfo?.formats?.find((f) => f.format_id === selectedFormatId)
    ?? videoInfo?.formats?.[0]
    ?? null;

  const isMember = membership?.isActive === true;
  const canParse = isMember || hasFreeQuota;
  const isDisabled = isParsing || !videoUrl.trim() || !canParse;

  // 智能提取链接
  const handleUrlChange = (val: string) => {
    const extracted = extractVideoUrl(val);
    onUrlChange(extracted !== val ? extracted : val);
  };

  const handleParse = () => {
    onParse();
    setSelectedFormatId(null);
  };

  const handleCopyUrl = async (url: string) => {
    setCopying(true);
    try {
      await navigator.clipboard.writeText(url);
      antMessage.success("链接已复制到剪贴板");
    } catch {
      antMessage.error("复制失败，请手动复制");
    } finally {
      setCopying(false);
    }
  };

  const platformName = videoInfo ? getPlatformName(videoInfo.extractor) : "";
  const platformColor = PLATFORM_COLOR[String(videoInfo?.extractor || "").toLowerCase()] || "#5aa978";

  return (
    <div className="video-page">
      {/* Hero */}
      <div className="video-page-hero">
        <div className="video-page-hero-inner">
          <div className="video-page-hero-icon">
            <PlayCircleOutlined />
          </div>
          <div className="video-page-hero-text">
            <h1 className="video-page-title">视频无水印解析</h1>
            <p className="video-page-desc">
              粘贴视频链接，提取无水印下载地址 · 支持抖音、B站、快手、小红书等
            </p>
          </div>
          <div className="video-page-hero-badge">
            {isMember ? (
              <Tag icon={<CrownOutlined />} color="gold" className="video-member-badge">
                会员 · 无限使用
              </Tag>
            ) : (
              <div className="video-free-badge">
                <span className={"vp-quota-dot " + (hasFreeQuota ? "ok" : "empty")} />
                <span>{hasFreeQuota ? "今日免费：剩余 1 次" : "今日免费次数已用完"}</span>
                {!hasFreeQuota && (
                  <Button type="link" size="small" onClick={onGoMembership}>
                    升级会员 →
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="video-page-body">
        {/* 左列 */}
        <div className="video-page-main">
          {/* URL 输入 */}
          <div className="video-input-card">
            <div className="video-input-label">
              <LinkOutlined style={{ marginRight: 6, color: "#5aa978" }} />
              视频链接（支持直接粘贴分享文字，自动提取链接）
            </div>
            <div className="video-input-row">
              <Input
                className="video-url-input"
                size="large"
                prefix={<LinkOutlined style={{ color: "#94a3b8" }} />}
                placeholder="粘贴视频链接或分享文字，自动识别平台..."
                value={videoUrl}
                onChange={(e) => handleUrlChange(e.target.value)}
                onPressEnter={() => { if (!isDisabled) handleParse(); }}
                disabled={isParsing}
                allowClear
              />
              <Tooltip
                title={
                  !canParse ? "今日免费次数已用完，升级会员可无限使用" :
                  !videoUrl.trim() ? "请先输入视频链接" : ""
                }
              >
                <Button
                  className="video-parse-btn"
                  type="primary"
                  size="large"
                  icon={isParsing ? <LoadingOutlined /> : <ThunderboltOutlined />}
                  onClick={handleParse}
                  disabled={isDisabled}
                  loading={isParsing}
                >
                  {isParsing ? "解析中..." : "立即解析"}
                </Button>
              </Tooltip>
            </div>
          </div>

          {/* 解析中 */}
          {isParsing && !videoInfo && (
            <div className="video-loading-card">
              <Spin indicator={<LoadingOutlined style={{ fontSize: 36, color: "#5aa978" }} spin />} />
              <div className="video-loading-text">
                <strong>正在解析视频信息...</strong>
                <span>正在获取无水印下载地址，请稍候（约 5~15 秒）</span>
              </div>
            </div>
          )}

          {/* 解析结果 */}
          {videoInfo && (
            <div className="video-result-card">
              {/* 视频信息头 */}
              <div className="video-result-info-header">
                {videoInfo.thumbnail && (
                  <img
                    className="video-result-thumb"
                    src={videoInfo.thumbnail}
                    alt="封面"
                  />
                )}
                <div className="video-result-meta">
                  {videoInfo.title && (
                    <div className="video-result-title-text">{videoInfo.title}</div>
                  )}
                  <div className="video-result-tags">
                    {videoInfo.extractor && (
                      <Tag color={platformColor}>{platformName}</Tag>
                    )}
                    {videoInfo.duration && (
                      <Tag>{formatDuration(videoInfo.duration)}</Tag>
                    )}
                    <Tag color="green">{(videoInfo.formats?.length ?? 0)} 个格式</Tag>
                  </div>
                </div>
                <Button
                  size="small"
                  type="text"
                  danger
                  onClick={() => { setSelectedFormatId(null); onClearResult(); }}
                >
                  清空
                </Button>
              </div>

              {/* 格式列表 */}
              <div className="video-formats-list">
                <div className="video-formats-label">选择下载格式</div>
                {(videoInfo.formats ?? []).map((fmt) => {
                  const isVideo = fmt.is_video !== false;
                  const isSelected = (selectedFormatId ?? videoInfo.formats?.[0]?.format_id) === fmt.format_id;
                  return (
                    <div
                      key={fmt.format_id}
                      className={"video-format-item" + (isSelected ? " selected" : "")}
                      onClick={() => setSelectedFormatId(fmt.format_id)}
                    >
                      <div className="video-format-icon">
                        {isVideo ? (
                          <VideoCameraOutlined style={{ color: "#5aa978" }} />
                        ) : (
                          <PictureOutlined style={{ color: "#fb7299" }} />
                        )}
                      </div>
                      <div className="video-format-info">
                        <span className="video-format-name">
                          {isVideo ? "视频" : "图片"}
                          {fmt.width && fmt.height ? ` ${fmt.width}×${fmt.height}` : ""}
                          {fmt.format_note ? ` · ${fmt.format_note}` : ""}
                        </span>
                        {fmt.filesize && (
                          <span className="video-format-size">{formatFileSize(fmt.filesize)}</span>
                        )}
                      </div>
                      <div className="video-format-check">
                        {isSelected && <span className="video-format-check-dot" />}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* 操作按钮 */}
              {selectedFormat && (
                <div className="video-result-actions">
                  <div className="video-format-url-preview">
                    <span className="video-format-url-text">{selectedFormat.url.slice(0, 60)}...</span>
                  </div>
                  <div className="video-result-actions-btns">
                    <Button
                      type="primary"
                      icon={<CopyOutlined />}
                      className="video-copy-btn"
                      loading={copying}
                      onClick={() => handleCopyUrl(selectedFormat.url)}
                    >
                      复制无水印链接
                    </Button>
                    <Tooltip title="在浏览器中打开（粘贴到浏览器地址栏可下载）">
                      <Button
                        icon={<DownloadOutlined />}
                        href={selectedFormat.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        浏览器下载
                      </Button>
                    </Tooltip>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 超配额引导 */}
          {!isMember && !hasFreeQuota && !isParsing && !videoInfo && (
            <div className="video-quota-empty">
              <CrownOutlined className="quota-empty-icon" />
              <p className="quota-empty-title">今日免费解析次数已用完</p>
              <p className="quota-empty-sub">升级会员后，每天可无限次解析视频内容</p>
              <Button type="primary" size="large" onClick={onGoMembership}>
                查看会员套餐
              </Button>
            </div>
          )}
        </div>

        {/* 右侧说明栏 */}
        <div className="video-page-sidebar">
          <div className="video-how-card">
            <div className="video-how-title">使用方法</div>
            <div className="video-how-steps">
              <div className="video-how-step">
                <div className="video-how-step-num">1</div>
                <div className="video-how-step-text">复制视频/分享文字</div>
              </div>
              <div className="video-how-step">
                <div className="video-how-step-num">2</div>
                <div className="video-how-step-text">粘贴到上方输入框</div>
              </div>
              <div className="video-how-step">
                <div className="video-how-step-num">3</div>
                <div className="video-how-step-text">点击「立即解析」</div>
              </div>
              <div className="video-how-step">
                <div className="video-how-step-num">4</div>
                <div className="video-how-step-text">复制链接或直接下载</div>
              </div>
            </div>
          </div>

          <div className="video-platform-card">
            <div className="video-platform-title">支持平台</div>
            <div className="video-platform-list">
              {SUPPORTED_PLATFORMS.map((p) => (
                <Tag key={p.label} color={p.color} className="video-platform-tag">
                  {p.label}
                </Tag>
              ))}
            </div>
          </div>


        </div>
      </div>
    </div>
  );
}
