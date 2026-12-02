export interface TemplateOptions {
  title: string
  body: string
  hasMind: boolean
  hasMermaid: boolean
  /** 是否内联 CSS（PDF 模式，避免 CDN 依赖） */
  inlineCss?: boolean
}

const KATEX_CDN = 'https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css'
const KATEX_CDN_BASE = 'https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/'
// 使用 UMD 格式，兼容性最好，避免 ES Module 跨域问题
const MERMAID_CDN = 'https://cdn.jsdelivr.net/npm/mermaid@12.4.0/dist/mermaid.min.js'
// highlight.js CSS 主题（github 风格，与应用浅色主题一致）
const HLJS_CSS_CDN = 'https://cdn.jsdelivr.net/npm/highlight.js@11/styles/github.min.css'

// Vite raw imports for inline CSS (PDF offline mode)
import katexCssRaw from 'katex/dist/katex.min.css?raw'
import hljsCssRaw from 'highlight.js/styles/github.css?raw'

/** 将 KaTeX CSS 中的相对字体路径替换为 CDN 绝对路径 */
function resolveKatexFontUrls(css: string): string {
  return css.replace(/url\(fonts\//g, `url(${KATEX_CDN_BASE}fonts/`)
}

const EXPORT_ASSETS = {
  katexCss: {
    cdn: KATEX_CDN,
    // 导出 HTML 所在目录下的 js/katex.min.css（用户可自行提供以支持离线样式）
    local: 'js/katex.min.css',
  },
  hljsCss: {
    cdn: HLJS_CSS_CDN,
    // 对应 highlight.js github 主题 CSS 的本地版本文件名
    local: 'js/highlight-github.min.css',
  },
  mermaid: {
    cdn: MERMAID_CDN,
    // 本地 mermaid UMD 版本脚本路径
    local: 'js/mermaid.min.js',
  },
} as const

export function generateHTMLTemplate(options: TemplateOptions): string {
  const useInlineCss = options.inlineCss === true

  // CSS 部分：内联模式下直接嵌入 CSS，否则使用 CDN + 本地 fallback
  const cssBlock = useInlineCss
    ? `<style>${resolveKatexFontUrls(katexCssRaw)}</style>
  <style>${hljsCssRaw}</style>`
    : `<link rel="stylesheet" href="${EXPORT_ASSETS.katexCss.cdn}">
  <link rel="stylesheet" href="${EXPORT_ASSETS.katexCss.local}">
  <link rel="stylesheet" href="${EXPORT_ASSETS.hljsCss.cdn}">
  <link rel="stylesheet" href="${EXPORT_ASSETS.hljsCss.local}">`

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${options.title}</title>
  ${!useInlineCss ? `<script>
    function loadScriptLocalFirst(localSrc, cdnSrc) {
      var s = document.createElement('script');
      s.src = localSrc;
      s.defer = true;
      s.onerror = function () {
        var cdn = document.createElement('script');
        cdn.src = cdnSrc;
        cdn.defer = true;
        document.head.appendChild(cdn);
      };
      document.head.appendChild(s);
    }
  </script>` : ''}
  ${cssBlock}
  ${options.hasMermaid ? `<script>
    loadScriptLocalFirst('${EXPORT_ASSETS.mermaid.local}', '${EXPORT_ASSETS.mermaid.cdn}');
  </script>
  <script>
    (function() {
      const initMermaid = function() {
        if (typeof mermaid !== 'undefined') {
          mermaid.initialize({ startOnLoad: true, layout: 'dagre', theme: 'default', look: 'classic' });
        }
      };
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initMermaid);
      } else {
        initMermaid();
      }
    })();
  </script>` : ''}
  <script>
    (function() {
      function toggleTocSections(expand) {
        var items = document.querySelectorAll('.md-toc-root .md-toc-item');
        items.forEach(function(item) {
          var isLevelOne = item.classList.contains('md-toc-level-1');
          item.hidden = !expand && !isLevelOne;
        });

        var sections = document.querySelectorAll('.md-toc-root details');
        sections.forEach(function(section) {
          if (expand) {
            section.setAttribute('open', 'open');
          } else {
            section.removeAttribute('open');
          }
        });
      }

      function initTocToggle() {
        var summary = document.querySelector('.md-toc-summary');
        if (!summary) return;

        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'md-toc-toggle-all';

        var expanded = false;

        function renderIcon() {
          if (expanded) {
            // 减号图标：当前为展开状态，可点击折叠到一级目录
            button.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" stroke-width="1.2"></circle><line x1="4" y1="8" x2="12" y2="8" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"></line></svg>';
            button.setAttribute('aria-label', '折叠到一级目录');
          } else {
            // 加号图标：当前为折叠状态，可点击展开全部目录
            button.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" stroke-width="1.2"></circle><line x1="4" y1="8" x2="12" y2="8" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"></line><line x1="8" y1="4" x2="8" y2="12" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"></line></svg>';
            button.setAttribute('aria-label', '展开全部目录');
          }
        }

        button.addEventListener('click', function(event) {
          // 阻止触发外层 summary 的默认折叠行为，只控制目录层级
          event.stopPropagation();
          event.preventDefault();

          expanded = !expanded;
          toggleTocSections(expanded);
          renderIcon();
        });

        summary.appendChild(button);
        toggleTocSections(expanded);
        renderIcon();
      }

      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initTocToggle);
      } else {
        initTocToggle();
      }
    })();
  </script>
  <style id="haomd-tpl-typography">
    body { font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans CJK SC', 'Source Han Sans CN', 'Segoe UI', Helvetica, Arial, sans-serif; padding: 20px; color: #1a1a1a; }
    .markdown-body {
      max-width: 800px;
      margin: 0 auto;
      line-height: 1.7;
    }
    /* 导出 HTML 中的 TOC 浮动目录容器与列表缩进（靠正文而非窗边） */
    .markdown-body .md-toc-container {
      position: fixed;
      top: 40px;
      /* 以正文居中线为基准，向左偏移：400(半宽) + 24(间距) + 220(目录宽) */
      left: calc(50% - 400px - 60px - 220px);
      width: 220px;
      max-height: calc(100vh - 120px);
      overflow-y: auto;
      padding: 8px 12px;
      border: 1px solid #e4e4e4;
      border-radius: 4px;
      background-color: #fafafa;
      font-size: 0.9em;
      z-index: 100;
    }
    .markdown-body .md-toc-summary {
      cursor: pointer;
      font-weight: 600;
      margin-bottom: 4px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .markdown-body .md-toc-toggle-all {
      border: none;
      background: transparent;
      padding: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 20px;
      height: 20px;
      color: #666;
      cursor: pointer;
    }
    .markdown-body .md-toc-toggle-all:hover {
      color: #111;
    }
    .markdown-body .md-toc-toggle-all svg {
      width: 16px;
      height: 16px;
      display: block;
    }
    .markdown-body .md-toc-root {
      margin: 0;
      padding-left: 0;
    }
    .markdown-body .md-toc-root a {
      color: inherit;
      text-decoration: none;
    }
    .markdown-body .md-toc-root a:visited {
      color: inherit;
    }
    .markdown-body .md-toc-root a:hover {
      color: var(--md-toc-link-hover-color, #555);
      text-decoration: underline;
    }
    .markdown-body .md-toc-root ul {
      margin: 0;
      padding-left: 0;
    }
    .markdown-body .md-toc-item {
      list-style: none;
      margin: 2px 0;
    }
    .markdown-body .md-toc-root .md-toc-item[hidden] {
      display: none !important;
    }
    .markdown-body .md-toc-level-1 {
      font-weight: 600;
    }
    .markdown-body .md-toc-level-2 {
      padding-left: 16px;
    }
    .markdown-body .md-toc-level-3 {
      padding-left: 32px;
      font-size: 0.95em;
    }
    .markdown-body em {
      font-style: italic;
      display: inline-block;
      transform: skewX(-8deg);
      font-family: "Noto Serif SC", "Songti SC", "STSong", "Source Han Serif SC",
                   system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }
    img { max-width: 100%; height: auto; }
    pre { background-color: #f6f8fa; padding: 16px; border-radius: 6px; overflow: auto; }
    pre.mermaid { background-color: transparent; padding: 0; }
    code { font-family: ui-monospace, SFMono-Regular, SF Mono, Menlo, Consolas, Liberation Mono, monospace; font-size: 0.9em; }
    .katex-display { overflow-x: auto; overflow-y: hidden; }
    table { border-collapse: collapse; width: 100%; }
    th, td { border: 1px solid #dfe2e5; padding: 6px 13px; }
    th { background-color: #f6f8fa; }
    blockquote { border-left: 4px solid #dfe2e5; margin: 0; padding-left: 16px; color: #6a737d; }
    @media (max-width: 1100px) {
      .markdown-body {
        max-width: 800px;
      }
      .markdown-body .md-toc-container {
        position: static;
        left: auto;
        width: auto;
        max-height: none;
        margin-bottom: 12px;
      }
    }
    @media print {
      @page {
        size: A4 portrait;
        margin: 1.5cm;
      }
      html,
      body,
      #root {
        height: auto !important;
        min-height: auto !important;
        overflow: visible !important;
        background: white !important;
      }
      body {
        margin: 0 !important;
        padding: 0 !important;
        font-family: 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans CJK SC', 'Source Han Sans CN', -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif !important;
      }
      .markdown-body {
        width: 100%;
        max-width: calc(210mm - 3cm);
        margin: 0 auto;
        padding: 0;
      }
      .markdown-body pre {
        overflow: visible !important;
        white-space: pre-wrap !important;
        word-break: break-word !important;
      }
      .markdown-body table {
        table-layout: fixed;
        width: 100%;
      }
      .markdown-body blockquote,
      .markdown-body figure {
        break-inside: avoid;
        page-break-inside: avoid;
      }
      h1 {
        break-before: page;
        page-break-before: always;
      }
      h1:first-of-type {
        break-before: auto;
        page-break-before: auto;
      }
      h2,
      h3 {
        break-after: avoid;
        page-break-after: avoid;
      }
      .page-break {
        break-before: page;
        page-break-before: always;
      }
      /* 打印/导出为 PDF 时隐藏目录 TOC */
      .markdown-body .md-toc-item {
        display: none !important;
      }
      .markdown-body .md-toc-container {
        display: none !important;
      }
      * {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
    }
  </style>
</head>
<body>
  ${options.body}
</body>
</html>`
}
