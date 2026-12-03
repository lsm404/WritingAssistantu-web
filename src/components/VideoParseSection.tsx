import { useState, useCallback } from "react";
import { Button, Input, Spin, Tag, Tooltip } from "antd";
import {
  PlayCircleOutlined,
  LoadingOutlined,
  ThunderboltOutlined,
  FileTextOutlined,
  BulbOutlined,
  CrownOutlined,
  LinkOutlined,
  ClearOutlined,
} from "@ant-design/icons";
import type { UserMembership, UserQuotaSummary } from "../lib/types";

const { TextArea } = Input;

export type VideoParseResult = {
  transcript: string;
  title?: string;
  platform?: string;
  duration?: number;
};

export type VideoParseProps = {
  membership: UserMembership | null;
  quota: UserQuotaSummary | null;
  hasFreeQuota: boolean;
  usedToday: number;
  isParsing: boolean;
  parseResult: VideoParseResult | null;
  videoUrl: string;
  onUrlChange: (url: string) => void;
  onParse: () => void;
  onFillTopic: (text: string) => void;
  onFillSource: (text: string) => void;
  onClearResult: () => void;
  onGoMembership: () => void;
};

function detectPlatform(url: string): string | null {
  if (/bilibili\.com|b23\.tv/i.test(url)) return "bilibili";
  if (/douyin\.com|iesdouyin\.com/i.test(url)) return "douyin";
  if (/weibo\.com/i.test(url)) return "weibo";
  if (/kuaishou\.com/i.test(url)) return "kuaishou";
  if (/youtube\.com|youtu\.be/i.test(url)) return "youtube";
  if (/xiaohongshu\.com|xhslink\.com/i.test(url)) return "xiaohongshu";
  return null;
}

const PLATFORM_LABELS: Record<string, { label: string; color: string }> = {
  bilibili: { label: "哔哩哔哩", color: "#fb7299" },
  douyin: { label: "抖音", color: "#161823" },
  weibo: { label: "微博", color: "#e6162d" },
  kuaishou: { label: "快手", color: "#ff4906" },
  youtube: { label: "YouTube", color: "#ff0000" },
  xiaohongshu: { label: "小红书", color: "#fe2c55" },
};

function formatDuration(seconds?: number) {
  if (!seconds) return "";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m + ":" + String(s).padStart(2, "0");
}

export function VideoParseSection({
  membership,
  hasFreeQuota,
  usedToday,
  isParsing,
  parseResult,
  videoUrl,
  onUrlChange,
  onParse,
  onFillTopic,
  onFillSource,
  onClearResult,
  onGoMembership,
}: VideoParseProps) {
  const [editableTranscript, setEditableTranscript] = useState("");

  const handleResultChange = useCallback((val: string) => {
    setEditableTranscript(val);
  }, []);

  const handleParse = () => {
    setEditableTranscript("");
    onParse();
  };

  const currentTranscript = parseResult
    ? editableTranscript || parseResult.transcript
    : "";

  const isMember = membership?.isActive === true;
  const detectedPlatform = detectPlatform(videoUrl);
  const platformInfo = detectedPlatform ? PLATFORM_LABELS[detectedPlatform] : null;

  const canParse = isMember || hasFreeQuota;
  const isDisabled = isParsing || !videoUrl.trim() || !canParse;

  return (
    <div className="video-parse-section">
      <div className="video-parse-header">
        <div className="video-parse-header-left">
          <PlayCircleOutlined className="video-parse-header-icon" />
          <span className="video-parse-title">视频内容解析</span>
          <span className="video-parse-subtitle">提取视频字幕/文案，一键转化为创作素材</span>
        </div>
        <div className="video-parse-header-right">
          {isMember ? (
            <Tag
              className="video-parse-member-tag"
              icon={<CrownOutlined />}
              color="gold"
            >
              会员无限使用
            </Tag>
          ) : (
            <div className="video-parse-free-quota">
              <span className={"video-parse-quota-dot " + (hasFreeQuota ? "quota-dot--ok" : "quota-dot--empty")} />
              <span className="video-parse-quota-label">
                {hasFreeQuota ? (
                  <>今日免费次数：<strong>1</strong> 次剩余</>
                ) : (
                  <>今日免费次数已用完</>
                )}
              </span>
              {!hasFreeQuota && (
                <Button
                  size="small"
                  type="link"
                  className="video-parse-upgrade-btn"
                  onClick={onGoMembership}
                >
                  升级会员
                </Button>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="video-parse-input-row">
        <div className="video-parse-input-wrap">
          <Input
            className="video-parse-url-input"
            prefix={
              platformInfo ? (
                <Tag
                  color={platformInfo.color}
                  className="video-parse-platform-tag"
                  style={{ margin: 0 }}
                >
                  {platformInfo.label}
                </Tag>
              ) : (
                <LinkOutlined className="video-parse-link-icon" />
              )
            }
            placeholder="粘贴视频链接（支持 B站、抖音、微博、快手等）"
            value={videoUrl}
            onChange={(e) => onUrlChange(e.target.value)}
            onPressEnter={() => { if (!isDisabled) handleParse(); }}
            disabled={isParsing}
            allowClear
          />
        </div>
        <Tooltip
          title={
            !isMember && !hasFreeQuota
              ? "今日免费次数已用完，升级会员可无限使用"
              : !videoUrl.trim()
              ? "请先输入视频链接"
              : ""
          }
        >
          <Button
            className="video-parse-submit-btn"
            type="primary"
            icon={isParsing ? <LoadingOutlined /> : <ThunderboltOutlined />}
            onClick={handleParse}
            disabled={isDisabled}
            loading={isParsing}
          >
            {isParsing ? "解析中..." : "开始解析"}
          </Button>
        </Tooltip>
      </div>

      {isParsing && !parseResult && (
        <div className="video-parse-loading">
          <Spin
            indicator={<LoadingOutlined style={{ fontSize: 28, color: "#5aa978" }} spin />}
          />
          <p className="video-parse-loading-text">正在解析视频内容，请稍候...</p>
        </div>
      )}

      {parseResult && (
        <div className="video-parse-result">
          <div className="video-parse-result-meta">
            {parseResult.title && (
              <div className="video-parse-result-title">
                <FileTextOutlined style={{ marginRight: 6, color: "#5aa978" }} />
                <span>{parseResult.title}</span>
              </div>
            )}
            <div className="video-parse-result-meta-right">
              {parseResult.platform && PLATFORM_LABELS[parseResult.platform] && (
                <Tag color={PLATFORM_LABELS[parseResult.platform].color} style={{ fontSize: 11 }}>
                  {PLATFORM_LABELS[parseResult.platform].label}
                </Tag>
              )}
              {parseResult.duration ? (
                <span className="video-parse-duration">{formatDuration(parseResult.duration)}</span>
              ) : null}
              <span className="video-parse-char-count">
                {currentTranscript.length} 字
              </span>
            </div>
          </div>

          <TextArea
            className="video-parse-transcript"
            value={currentTranscript}
            onChange={(e) => handleResultChange(e.target.value)}
            autoSize={{ minRows: 5, maxRows: 14 }}
            placeholder="解析内容将显示在这里，可直接编辑..."
          />

          <div className="video-parse-actions">
            <div className="video-parse-actions-left">
              <Tooltip title="将视频标题+部分内容填入创作主题">
                <Button
                  size="small"
                  icon={<BulbOutlined />}
                  className="video-parse-action-btn"
                  onClick={() => {
                    const topic = parseResult.title
                      ? parseResult.title + "：" + currentTranscript.slice(0, 120)
                      : currentTranscript.slice(0, 200);
                    onFillTopic(topic);
                  }}
                  disabled={!currentTranscript.trim()}
                >
                  填入主题
                </Button>
              </Tooltip>
              <Tooltip title="将完整解析文本填入「参考文章」，用于参考改写">
                <Button
                  size="small"
                  icon={<FileTextOutlined />}
                  className="video-parse-action-btn"
                  onClick={() => onFillSource(currentTranscript)}
                  disabled={!currentTranscript.trim()}
                >
                  填入参考文章
                </Button>
              </Tooltip>
            </div>
            <Button
              size="small"
              type="text"
              icon={<ClearOutlined />}
              danger
              onClick={() => {
                setEditableTranscript("");
                onClearResult();
              }}
            >
              清空
            </Button>
          </div>
        </div>
      )}

      {!isMember && !hasFreeQuota && !isParsing && !parseResult && (
        <div className="video-parse-empty-state">
          <CrownOutlined className="video-parse-empty-icon" />
          <p className="video-parse-empty-text">今日免费解析次数已用完</p>
          <p className="video-parse-empty-sub">升级会员，无限次解析视频内容</p>
          <Button type="primary" size="small" onClick={onGoMembership}>
            查看会员套餐
          </Button>
        </div>
      )}

      {!parseResult && !isParsing && (isMember || hasFreeQuota) && (
        <div className="video-parse-platform-tips">
          支持平台：哔哩哔哩 · 抖音 · 微博 · 快手 · 小红书 · YouTube
        </div>
      )}
    </div>
  );
}
