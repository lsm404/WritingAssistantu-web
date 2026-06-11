export function extractTitleFromMarkdown(markdown: string, fallback: string) {
  const heading = markdown
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line.startsWith("# "));
  return (heading ? heading.replace(/^#\s+/, "") : fallback).trim().slice(0, 64);
}

export function summarizeMarkdown(markdown: string) {
  return markdown
    .replace(/^#+\s+/gm, "")
    .replace(/[*_`>#-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

export function stripUnicodeReplacementChars(text: string) {
  return String(text || "")
    .replace(/\uFFFD+/g, "")
    .replace(/\s+([，。！？；：])/g, "$1");
}

function escapeHtml(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderInlineMarkdown(text: string) {
  let html = escapeHtml(text);
  const restoreSafeEditorSpans = (value: string) =>
    value
      .replace(/&lt;(\/?u)&gt;/g, "<$1>")
      .replace(
        /&lt;span\s+style=&quot;((?:color|background-color):#[0-9a-fA-F]{3,6}|font-size:(?:14|16|18|20|24)px)&quot;&gt;([\s\S]*?)&lt;\/span&gt;/g,
        '<span style="$1">$2</span>',
      );
  html = html.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_match, alt, src) => {
    const cleanAlt = escapeHtml(String(alt || "").trim());
    const cleanSrc = String(src || "").trim();
    return `<img src="${cleanSrc}" alt="${cleanAlt}" />`;
  });
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_match, label, href) => {
    const cleanHref = String(href || "").trim();
    return `<a href="${cleanHref}">${escapeHtml(String(label || "").trim())}</a>`;
  });
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
  return restoreSafeEditorSpans(html);
}

export function markdownToWechatHtml(markdown: string) {
  const lines = String(markdown || "").replace(/\r\n/g, "\n").trim().split("\n");
  const html: string[] = [];
  let paragraph: string[] = [];
  let listItems: string[] = [];
  let listTag: "ul" | "ol" | null = null;

  const flushParagraph = () => {
    if (!paragraph.length) return;
    html.push(`<p>${renderInlineMarkdown(paragraph.join("<br />"))}</p>`);
    paragraph = [];
  };

  const flushList = () => {
    if (!listTag || !listItems.length) return;
    html.push(`<${listTag}>${listItems.map((item) => `<li>${renderInlineMarkdown(item)}</li>`).join("")}</${listTag}>`);
    listItems = [];
    listTag = null;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      flushList();
      html.push("<p><br /></p>");
      continue;
    }

    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      flushParagraph();
      flushList();
      const level = Math.min(headingMatch[1].length, 6);
      html.push(`<h${level}>${renderInlineMarkdown(headingMatch[2].trim())}</h${level}>`);
      continue;
    }

    const ulMatch = line.match(/^[-*]\s+(.+)$/);
    if (ulMatch) {
      flushParagraph();
      listTag = "ul";
      listItems.push(ulMatch[1].trim());
      continue;
    }

    const olMatch = line.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      flushParagraph();
      listTag = "ol";
      listItems.push(olMatch[1].trim());
      continue;
    }

    flushList();
    paragraph.push(line);
  }

  flushParagraph();
  flushList();
  return html.join("\n");
}

function isImageBlock(block: string) {
  return /^!\[[^\]]*\]\([^)]+\)$/.test(block.trim());
}

function isHeadingBlock(block: string) {
  return /^#{1,6}\s+.+$/.test(block.trim());
}

export function partitionMarkdownForImages(markdown: string, count: number) {
  const normalizedMarkdown = String(markdown || "").trim();
  if (!normalizedMarkdown || count <= 0) {
    return {
      prefixMarkdown: "",
      sections: [] as string[],
    };
  }

  const blocks = normalizedMarkdown
    .split(/\n\s*\n+/)
    .map((block) => block.trim())
    .filter(Boolean);

  let prefixEnd = 0;
  while (prefixEnd < blocks.length && isHeadingBlock(blocks[prefixEnd])) {
    prefixEnd += 1;
  }

  const prefixBlocks = blocks.slice(0, prefixEnd);
  const bodyBlocks = blocks.slice(prefixEnd).filter((block) => !isImageBlock(block));
  if (!bodyBlocks.length) {
    return {
      prefixMarkdown: prefixBlocks.join("\n\n"),
      sections: [],
    };
  }

  const sectionCount = Math.max(1, Math.min(count, bodyBlocks.length));
  const sections = Array.from({ length: sectionCount }, (_, index) => {
    const start = Math.floor((index * bodyBlocks.length) / sectionCount);
    const end = Math.floor(((index + 1) * bodyBlocks.length) / sectionCount);
    return bodyBlocks.slice(start, end).join("\n\n").trim();
  }).filter(Boolean);

  return {
    prefixMarkdown: prefixBlocks.join("\n\n"),
    sections,
  };
}

export function mergeArticleWithImages(markdown: string, imageUrls: string[]) {
  const cleanUrls = imageUrls.map((url) => String(url || "").trim()).filter(Boolean);
  if (!cleanUrls.length) return markdown;

  const normalizedMarkdown = String(markdown || "").trim();
  if (!normalizedMarkdown) {
    return cleanUrls.map((url, index) => `![配图 ${index + 1}](${url})`).join("\n\n");
  }

  const { prefixMarkdown, sections } = partitionMarkdownForImages(normalizedMarkdown, cleanUrls.length);
  if (!sections.length) {
    return [normalizedMarkdown, ...cleanUrls.map((url, index) => `![配图 ${index + 1}](${url})`)].join("\n\n");
  }

  const mergedBlocks: string[] = [];
  if (prefixMarkdown) {
    mergedBlocks.push(prefixMarkdown);
  }

  let inserted = 0;
  sections.forEach((section) => {
    mergedBlocks.push(section);
    if (inserted < cleanUrls.length) {
      mergedBlocks.push(`![配图 ${inserted + 1}](${cleanUrls[inserted]})`);
      inserted += 1;
    }
  });

  while (inserted < cleanUrls.length) {
    mergedBlocks.push(`![配图 ${inserted + 1}](${cleanUrls[inserted]})`);
    inserted += 1;
  }

  return mergedBlocks.join("\n\n");
}
