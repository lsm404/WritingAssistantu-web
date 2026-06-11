const CARD_WIDTH = 720;
const CARD_HEIGHT = 960;
const CARD_PADDING_X = 78;
const CARD_TOP = 84;
const CARD_BOTTOM = 96;
const MAX_CARDS = 8;
const TARGET_CHARS_PER_CARD = 200;
const FONT_STACK = '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const BODY_FONT = `400 30px ${FONT_STACK}`;
const BODY_BOLD_FONT = `700 30px ${FONT_STACK}`;
const HEADING_FONT = `700 36px ${FONT_STACK}`;
const KICKER_FONT = `600 25px ${FONT_STACK}`;

type CarouselCard = {
  blocks: ContentBlock[];
};

type InlineToken = {
  text: string;
  color?: string;
  backgroundColor?: string;
  bold?: boolean;
};

type ContentBlock = {
  kind: "heading" | "paragraph";
  tokens: InlineToken[];
};

type DrawableLineSegment = InlineToken & {
  font: string;
};

type DrawableLine = DrawableLineSegment[];

function countContentChars(text: string) {
  return [...String(text || "")].filter((char) => /[\p{L}\p{N}]/u.test(char)).length;
}

function countTokensContentChars(tokens: InlineToken[]) {
  return tokens.reduce((sum, token) => sum + countContentChars(token.text), 0);
}

function normalizeSafeColor(value: string) {
  const color = String(value || "").trim();
  const hexMatch = color.match(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
  if (hexMatch) return color;

  const rgbMatch = color.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(?:0?\.\d+|1|0))?\s*\)$/i);
  if (!rgbMatch) return "";

  const [red, green, blue] = rgbMatch.slice(1, 4).map((part) => Math.max(0, Math.min(255, Number(part))));
  return `#${[red, green, blue].map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

function decodeHtmlEntities(value: string) {
  return String(value || "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function getSpanStyle(attributes: string) {
  const styleMatch = String(attributes || "").match(/\sstyle\s*=\s*(["'])(.*?)\1/i);
  const style = styleMatch?.[2] || "";
  const colorMatch = style.match(/(?:^|;)\s*color\s*:\s*([^;]+)/i);
  const backgroundMatch = style.match(/(?:^|;)\s*(?:background|background-color)\s*:\s*([^;]+)/i);

  return {
    color: normalizeSafeColor(colorMatch?.[1] || ""),
    backgroundColor: normalizeSafeColor(backgroundMatch?.[1] || ""),
  };
}

function cleanPlainText(value: string) {
  return decodeHtmlEntities(String(value || ""))
    .replace(/<u>([\s\S]*?)<\/u>/gi, "$1")
    .replace(/<\/?[^>]+>/g, "")
    .replace(/[ \t]+/g, " ");
}

function pushToken(tokens: InlineToken[], text: string, style: Partial<InlineToken>) {
  const cleanText = cleanPlainText(text);
  if (!cleanText) return;

  const previous = tokens[tokens.length - 1];
  if (
    previous &&
    previous.color === style.color &&
    previous.backgroundColor === style.backgroundColor &&
    Boolean(previous.bold) === Boolean(style.bold)
  ) {
    previous.text += cleanText;
    return;
  }

  tokens.push({ text: cleanText, ...style });
}

function parseInlineMarkdownTokens(input: string, inherited: Partial<InlineToken>) {
  const source = decodeHtmlEntities(String(input || ""));
  const tokens: InlineToken[] = [];
  const pattern = /!\[[^\]]*]\([^)]+\)|\[([^\]]+)]\([^)]+\)|\*\*([^*]+)\*\*|__([^_]+)__|\*([^*\n]+)\*|_([^_\n]+)_|`([^`]+)`/;
  let rest = source;

  while (rest) {
    const match = rest.match(pattern);
    if (!match || match.index === undefined) {
      pushToken(tokens, rest, inherited);
      break;
    }

    pushToken(tokens, rest.slice(0, match.index), inherited);

    if (match[0].startsWith("![")) {
      rest = rest.slice(match.index + match[0].length);
      continue;
    }

    const linkText = match[1];
    const boldText = match[2] || match[3];
    const emphasisText = match[4] || match[5];
    const codeText = match[6];

    if (linkText) {
      pushToken(tokens, linkText, inherited);
    } else if (boldText) {
      tokens.push(...parseInlineMarkdownTokens(boldText, { ...inherited, bold: true }));
    } else if (emphasisText) {
      tokens.push(...parseInlineMarkdownTokens(emphasisText, inherited));
    } else if (codeText) {
      pushToken(tokens, codeText, inherited);
    }

    rest = rest.slice(match.index + match[0].length);
  }

  return tokens;
}

function parseInlineTokens(input: string, inherited: Partial<InlineToken> = {}): InlineToken[] {
  const source = String(input || "");
  const tagPattern = /<(span|strong|b)\b([^>]*)>([\s\S]*?)<\/\1>/i;
  const match = source.match(tagPattern);

  if (!match || match.index === undefined) {
    return parseInlineMarkdownTokens(source, inherited);
  }

  const before = source.slice(0, match.index);
  const after = source.slice(match.index + match[0].length);
  const tag = match[1].toLowerCase();
  const nextStyle: Partial<InlineToken> = { ...inherited };

  if (tag === "span") {
    const spanStyle = getSpanStyle(match[2]);
    if (spanStyle.color) nextStyle.color = spanStyle.color;
    if (spanStyle.backgroundColor) nextStyle.backgroundColor = spanStyle.backgroundColor;
  }
  if (tag === "strong" || tag === "b") {
    nextStyle.bold = true;
  }

  return [
    ...parseInlineTokens(before, inherited),
    ...parseInlineTokens(match[3], nextStyle),
    ...parseInlineTokens(after, inherited),
  ];
}

function parseMarkdownBlocks(markdown: string) {
  const lines = String(markdown || "").replace(/\r\n/g, "\n").split("\n");
  const blocks: ContentBlock[] = [];
  let paragraph: string[] = [];
  let skippedLeadingTitle = false;

  const flushParagraph = () => {
    const text = paragraph.join(" ").replace(/\s+/g, " ").trim();
    paragraph = [];
    if (text) blocks.push({ kind: "paragraph", tokens: parseInlineTokens(text) });
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      continue;
    }
    if (/^!\[[^\]]*]\([^)]+\)$/.test(line)) {
      flushParagraph();
      continue;
    }

    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      flushParagraph();
      if (headingMatch[1].length === 1 && !skippedLeadingTitle) {
        skippedLeadingTitle = true;
        continue;
      }
      blocks.push({ kind: "heading", tokens: parseInlineTokens(headingMatch[2]) });
      continue;
    }

    const quoteMatch = line.match(/^>\s?(.+)$/);
    if (quoteMatch) {
      paragraph.push(quoteMatch[1]);
      continue;
    }

    const listMatch = line.match(/^(?:[-*]|\d+\.)\s+(.+)$/);
    if (listMatch) {
      paragraph.push(`\u2022 ${listMatch[1]}`);
      continue;
    }

    paragraph.push(line);
  }

  flushParagraph();
  return blocks;
}

function sliceTokensByContentChars(tokens: InlineToken[], targetChars: number) {
  const result: InlineToken[][] = [];
  let current: InlineToken[] = [];
  let currentCount = 0;

  const pushCurrent = () => {
    if (current.some((token) => token.text.trim())) {
      result.push(current);
    }
    current = [];
    currentCount = 0;
  };

  for (const token of tokens) {
    let tokenText = "";

    for (const char of [...token.text]) {
      tokenText += char;
      if (/[\p{L}\p{N}]/u.test(char)) {
        currentCount += 1;
      }
      if (currentCount >= targetChars) {
        current.push({ ...token, text: tokenText });
        tokenText = "";
        pushCurrent();
      }
    }

    if (tokenText) current.push({ ...token, text: tokenText });
  }

  pushCurrent();
  return result;
}

function extractTitle(markdown: string, fallback: string) {
  const heading = String(markdown || "")
    .split("\n")
    .map((line) => line.trim())
    .find((line) => /^#\s+/.test(line));
  return (heading ? heading.replace(/^#\s+/, "") : fallback).trim().slice(0, 32) || "\u56fe\u6587\u8f6e\u64ad";
}

function buildCarouselCards(markdown: string, fallbackTitle: string): CarouselCard[] {
  const title = extractTitle(markdown, fallbackTitle);
  const parsedBlocks = parseMarkdownBlocks(markdown);
  const cards: CarouselCard[] = [];
  let currentBlocks: ContentBlock[] = [];
  let currentCount = 0;

  const pushCard = () => {
    if (!currentBlocks.length) return;
    cards.push({ blocks: currentBlocks });
    currentBlocks = [];
    currentCount = 0;
  };

  for (const block of parsedBlocks) {
    const blockCount = countTokensContentChars(block.tokens);
    if (block.kind === "paragraph" && blockCount > TARGET_CHARS_PER_CARD) {
      for (const chunk of sliceTokensByContentChars(block.tokens, TARGET_CHARS_PER_CARD)) {
        if (currentCount >= TARGET_CHARS_PER_CARD * 0.65) pushCard();
        currentBlocks.push({ kind: "paragraph", tokens: chunk });
        currentCount += countTokensContentChars(chunk);
        if (currentCount >= TARGET_CHARS_PER_CARD) pushCard();
      }
      continue;
    }

    if (currentBlocks.length && currentCount + blockCount > TARGET_CHARS_PER_CARD && currentCount >= TARGET_CHARS_PER_CARD * 0.65) {
      pushCard();
    }
    currentBlocks.push(block);
    currentCount += blockCount;
  }

  pushCard();

  if (!cards.length) {
    cards.push({ blocks: [{ kind: "paragraph", tokens: parseInlineTokens(title) }] });
  }

  return cards.slice(0, MAX_CARDS);
}

function drawRoundedRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + width, y, x + width, y + height, radius);
  context.arcTo(x + width, y + height, x, y + height, radius);
  context.arcTo(x, y + height, x, y, radius);
  context.arcTo(x, y, x + width, y, radius);
  context.closePath();
}

function getTokenFont(token: InlineToken, blockKind: ContentBlock["kind"]) {
  if (blockKind === "heading") return HEADING_FONT;
  return token.bold ? BODY_BOLD_FONT : BODY_FONT;
}

function appendLineSegment(line: DrawableLine, segment: DrawableLineSegment) {
  if (!segment.text) return;
  const previous = line[line.length - 1];
  if (
    previous &&
    previous.font === segment.font &&
    previous.color === segment.color &&
    previous.backgroundColor === segment.backgroundColor &&
    Boolean(previous.bold) === Boolean(segment.bold)
  ) {
    previous.text += segment.text;
    return;
  }
  line.push(segment);
}

function trimLineEnd(line: DrawableLine) {
  const trimmed = [...line];
  while (trimmed.length) {
    const last = trimmed[trimmed.length - 1];
    const nextText = last.text.replace(/\s+$/g, "");
    if (nextText) {
      trimmed[trimmed.length - 1] = { ...last, text: nextText };
      break;
    }
    trimmed.pop();
  }
  return trimmed;
}

function wrapTokenLines(
  context: CanvasRenderingContext2D,
  tokens: InlineToken[],
  maxWidth: number,
  blockKind: ContentBlock["kind"],
) {
  const lines: DrawableLine[] = [];
  let currentLine: DrawableLine = [];
  let currentWidth = 0;

  const pushLine = () => {
    const trimmed = trimLineEnd(currentLine);
    if (trimmed.length) lines.push(trimmed);
    currentLine = [];
    currentWidth = 0;
  };

  for (const token of tokens) {
    const font = getTokenFont(token, blockKind);
    context.font = font;

    for (const char of [...String(token.text || "")]) {
      const safeChar = char === "\n" ? " " : char;
      const width = context.measureText(safeChar).width;

      if (currentWidth > 0 && currentWidth + width > maxWidth) {
        pushLine();
        if (!safeChar.trim()) continue;
      }

      if (currentWidth === 0 && !safeChar.trim()) continue;

      appendLineSegment(currentLine, { ...token, text: safeChar, font });
      currentWidth += width;
    }
  }

  pushLine();
  return lines;
}

function drawTokenLine(
  context: CanvasRenderingContext2D,
  line: DrawableLine,
  x: number,
  baselineY: number,
  lineHeight: number,
  defaultColor: string,
) {
  let cursorX = x;

  for (const segment of line) {
    context.font = segment.font;
    const width = context.measureText(segment.text).width;

    if (segment.backgroundColor) {
      context.fillStyle = segment.backgroundColor;
      drawRoundedRect(context, cursorX - 3, baselineY - lineHeight + 9, width + 6, lineHeight - 8, 5);
      context.fill();
    }

    context.fillStyle = segment.color || defaultColor;
    context.fillText(segment.text, cursorX, baselineY);
    cursorX += width;
  }
}

function drawContentBlocks(context: CanvasRenderingContext2D, blocks: ContentBlock[]) {
  const maxWidth = CARD_WIDTH - CARD_PADDING_X * 2;
  const maxY = CARD_HEIGHT - CARD_BOTTOM;
  let y = CARD_TOP + 118;

  for (const block of blocks) {
    const isHeading = block.kind === "heading";
    const lineHeight = isHeading ? 52 : 46;
    const color = isHeading ? "#111827" : "#334155";
    const beforeGap = isHeading ? (y > CARD_TOP + 118 ? 18 : 0) : 0;
    const afterGap = isHeading ? 14 : 20;
    const lines = wrapTokenLines(context, block.tokens, maxWidth, block.kind);

    y += beforeGap;

    for (const line of lines) {
      if (y + lineHeight > maxY) return;
      y += lineHeight;
      drawTokenLine(context, line, CARD_PADDING_X, y, lineHeight, color);
    }

    y += afterGap;
  }
}

function drawCard(card: CarouselCard, index: number, total: number, accountName: string) {
  const canvas = document.createElement("canvas");
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("CANVAS_UNAVAILABLE");

  const gradient = context.createLinearGradient(0, 0, CARD_WIDTH, CARD_HEIGHT);
  gradient.addColorStop(0, "#f9fafb");
  gradient.addColorStop(0.55, "#fff7ed");
  gradient.addColorStop(1, "#eef2ff");
  context.fillStyle = gradient;
  context.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  context.fillStyle = "rgba(255,255,255,0.76)";
  drawRoundedRect(context, 36, 36, CARD_WIDTH - 72, CARD_HEIGHT - 72, 30);
  context.fill();

  context.fillStyle = "#2563eb";
  context.font = KICKER_FONT;
  const brand = String(accountName || "\u516c\u4f17\u53f7").trim().slice(0, 16);
  context.fillText(`${brand}  ${String(index + 1).padStart(2, "0")}/${String(total).padStart(2, "0")}`, CARD_PADDING_X, CARD_TOP);

  context.textBaseline = "alphabetic";
  drawContentBlocks(context, card.blocks);

  return canvas.toDataURL("image/jpeg", 0.82);
}

function escapeHtmlAttribute(value: string) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export async function articleMarkdownToCarouselImages(markdown: string, fallbackTitle: string, accountName = "") {
  const cards = buildCarouselCards(markdown, fallbackTitle);
  return cards.map((card, index) => drawCard(card, index, cards.length, accountName));
}

export function buildWechatCarouselHtml(imageDataUrls: string[]) {
  const safeImages = imageDataUrls.map(escapeHtmlAttribute);
  const imageCount = Math.max(safeImages.length, 1);
  const slideSeconds = 3.2;
  const durationSeconds = Math.max(imageCount * slideSeconds, slideSeconds);
  const positions = safeImages.map((_, index) => -CARD_WIDTH * index);
  const keyTimes: string[] = [];
  const values: string[] = [];

  positions.forEach((x, index) => {
    const startTime = index / imageCount;
    const holdEnd = Math.min((index + 0.78) / imageCount, 1);
    const nextTime = (index + 1) / imageCount;
    const nextX = index === imageCount - 1 ? 0 : positions[index + 1];

    keyTimes.push(startTime.toFixed(4), holdEnd.toFixed(4), nextTime.toFixed(4));
    values.push(`${x} 0`, `${x} 0`, `${nextX} 0`);
  });

  const svgImages = safeImages
    .map(
      (src, index) => `
      <image href="${src}" x="${index * CARD_WIDTH}" y="0" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" preserveAspectRatio="xMidYMid slice" />`,
    )
    .join("");
  const thumbnails = safeImages
    .map(
      (src) => `
      <img src="${src}" style="display:inline-block;width:58px;height:78px;object-fit:cover;margin:0 6px 8px 0;border-radius:4px;vertical-align:top;" />`,
    )
    .join("");

  return `
<section style="margin:0 auto 18px;padding:0;line-height:0;">
  <section style="width:100%;overflow:hidden;border-radius:10px;margin:0;padding:0;line-height:0;">
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}" width="100%" height="auto" style="display:block;width:100%;height:auto;">
      <g>
        ${svgImages}
        <animateTransform attributeName="transform" type="translate" dur="${durationSeconds}s" values="${values.join(";")}" keyTimes="${keyTimes.join(";")}" repeatCount="indefinite" />
      </g>
    </svg>
  </section>
  <section style="margin-top:10px;font-size:0;line-height:0;text-align:left;">
    ${thumbnails}
  </section>
</section>
`.trim();
}
