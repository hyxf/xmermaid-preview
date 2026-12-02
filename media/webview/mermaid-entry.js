import mermaid from 'mermaid';
import Panzoom from '@panzoom/panzoom';
import { prepareLogosIcons } from './prepare-icons.js';

const mermaidThemes = new Set([
  'neo',
  'neo-dark',
  'default',
  'forest',
  'base',
  'dark',
  'neutral',
  'null',
  'redux',
  'redux-dark',
  'redux-color',
  'redux-dark-color',
]);
const diagramThemeKeys = [
  'flowchart',
  'sequence',
  'class',
  'er',
  'requirement',
  'state',
  'agentflow',
  'swimlane',
  'usecase',
  'venn',
];

function opaqueColorToHex(color) {
  if (
    !CSS.supports('color', color) ||
    /^(?:currentcolor|transparent|inherit|initial|unset|revert)$/i.test(color)
  ) {
    return undefined;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return undefined;
  context.fillStyle = '#010203';
  context.fillStyle = color;
  context.fillRect(0, 0, 1, 1);
  const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;
  if (alpha !== 255) return undefined;
  return `#${[red, green, blue]
    .map((channel) => channel.toString(16).padStart(2, '0'))
    .join('')}`;
}

function relativeLuminance(hexColor) {
  const channels = hexColor
    .slice(1)
    .match(/[\da-f]{2}/gi)
    .map((channel) => parseInt(channel, 16) / 255);
  return channels
    .map((channel) =>
      channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
    )
    .reduce(
      (sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index],
      0,
    );
}

function contrastTextColor(color) {
  const hex = opaqueColorToHex(color);
  if (!hex) return undefined;
  const luminance = relativeLuminance(hex);
  const darkContrast =
    (luminance + 0.05) / (relativeLuminance('#1b1b1b') + 0.05);
  const whiteContrast = 1.05 / (luminance + 0.05);
  return darkContrast >= whiteContrast ? '#1b1b1b' : '#ffffff';
}

function ensureReadableCustomFillText(sourceText) {
  return sourceText
    .split('\n')
    .map((line) => {
      const directive = line.match(
        /^(\s*(?:style\s+\S+|classDef\s+\S+)\s+)(.*)$/i,
      );
      if (!directive || /(?:^|,)\s*color\s*:/i.test(directive[2])) return line;
      const fill = directive[2].match(
        /(?:^|,)\s*fill\s*:\s*(#[\da-f]{3,8}|(?:rgb|hsl)a?\([^)]*\)|[a-z][a-z\d-]*)(?=\s*(?:,|$))/i,
      );
      if (!fill) return line;
      const textColor = contrastTextColor(fill[1]);
      return textColor
        ? `${directive[1]}${directive[2]},color:${textColor}`
        : line;
    })
    .join('\n');
}

function applyFlowchartDirection(sourceText, direction) {
  const lines = sourceText.split('\n');
  let inFrontmatter = false;
  let frontmatterSeen = false;
  for (let index = 0; index < lines.length; index += 1) {
    const trimmed = lines[index].trim();
    if (!frontmatterSeen && trimmed === '---') {
      inFrontmatter = !inFrontmatter;
      if (!inFrontmatter) frontmatterSeen = true;
      continue;
    }
    if (inFrontmatter || trimmed.startsWith('%%')) continue;
    const match = lines[index].match(
      /^(\s*)(flowchart|graph)(?=$|\s)(?:(\s+)(TB|TD|BT|LR|RL)\b)?(.*)$/i,
    );
    if (!match) continue;
    lines[index] = match[4]
      ? `${match[1]}${match[2]}${match[3]}${direction}${match[5]}`
      : `${match[1]}${match[2]} ${direction}${match[5]}`;
    break;
  }
  return lines.join('\n');
}

window.addEventListener('DOMContentLoaded', () => {
  const vscode = acquireVsCodeApi();
  const viewport = document.getElementById('viewport');
  const diagram = document.getElementById('diagram');
  const zoomLabel = document.getElementById('zoom-label');
  const panButton = document.getElementById('pan');
  const openSourceButton = document.createElement('button');
  openSourceButton.id = 'open-source';
  openSourceButton.title = 'Open source file';
  openSourceButton.setAttribute('aria-label', 'Open source file');
  const openSourceIcon = document.createElementNS(
    'http://www.w3.org/2000/svg',
    'svg',
  );
  openSourceIcon.setAttribute('viewBox', '0 0 24 24');
  openSourceIcon.setAttribute('aria-hidden', 'true');
  const openSourcePath = document.createElementNS(
    'http://www.w3.org/2000/svg',
    'path',
  );
  openSourcePath.setAttribute(
    'd',
    'M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h6M13 3v6h6M13 3l6 6m-4 5h7m0 0-3-3m3 3-3 3',
  );
  openSourceIcon.append(openSourcePath);
  openSourceButton.append(openSourceIcon);
  panButton.setAttribute('aria-pressed', 'true');
  panButton.title = 'Disable pan';
  panButton.setAttribute('aria-label', 'Disable pan');
  openSourceButton.addEventListener('click', () => {
    vscode.postMessage({ command: 'syncSource' });
  });
  const exportButton = document.getElementById('export');
  const themeButton = document.getElementById('theme-toggle');
  const exportMenu = document.getElementById('export-menu');
  const themeMenu = document.getElementById('theme-menu');
  const curveStyleButton = document.getElementById('curve-style-toggle');
  const curveStyleMenu = document.getElementById('curve-style-menu');
  const moreControl = document.querySelector('.more-control');
  const moreButton = document.getElementById('more-toggle');
  const moreMenu = document.getElementById('more-menu');
  const openSourceItem = document.createElement('div');
  openSourceItem.className = 'more-item';
  openSourceButton.title = '打开源文件';
  openSourceButton.setAttribute('aria-label', '打开源文件');
  const openSourceLabel = document.createElement('span');
  openSourceLabel.textContent = '打开源文件';
  openSourceButton.append(openSourceLabel);
  openSourceItem.append(openSourceButton);
  moreMenu.insertBefore(openSourceItem, exportButton.closest('.more-item'));
  const scrollZoomItem = document.createElement('div');
  scrollZoomItem.className = 'more-item';
  const scrollZoomButton = document.createElement('button');
  scrollZoomButton.id = 'scroll-zoom-toggle';
  scrollZoomButton.title = '滚轮缩放';
  scrollZoomButton.setAttribute('aria-label', '滚轮缩放');
  scrollZoomButton.setAttribute('aria-expanded', 'false');
  const scrollZoomMenu = document.createElement('div');
  scrollZoomMenu.id = 'scroll-zoom-menu';
  scrollZoomMenu.hidden = true;
  scrollZoomItem.append(scrollZoomButton, scrollZoomMenu);
  moreMenu.insertBefore(scrollZoomItem, openSourceItem);
  let options = {
    look: 'default',
    layout: 'auto',
    nodeSpacing: 50,
    rankSpacing: 50,
    direction: 'TB',
    fontFamily: 'default',
    fontSize: 16,
  };
  const optionMenus = new Map();
  const optionDefinitions = [
    {
      key: 'direction',
      label: '流程图方向',
      values: [
        ['TB', '自上而下'],
        ['BT', '自下而上'],
        ['LR', '自左向右'],
        ['RL', '自右向左'],
      ],
    },
    {
      key: 'spacing',
      label: '流程图间距',
      values: [
        ['nodeSpacing', '节点间距'],
        ['rankSpacing', '层级间距'],
      ],
      custom: true,
    },
    {
      key: 'font',
      label: '字体和字号',
      values: [
        ['fontFamily', '字体'],
        ['fontSize', '字号'],
      ],
      custom: true,
    },
  ];
  const hideOptionMenus = () => {
    for (const { button, menu } of optionMenus.values()) {
      menu.hidden = true;
      button.setAttribute('aria-expanded', 'false');
    }
  };
  const optionValue = (key) => options[key];
  const refreshOptionMenus = () => {
    for (const definition of optionDefinitions) {
      const entry = optionMenus.get(definition.key);
      if (!entry) continue;
      const current =
        definition.key === 'spacing' || definition.key === 'font'
          ? definition.key === 'spacing'
            ? `节点 ${options.nodeSpacing} · 层级 ${options.rankSpacing}`
            : `${options.fontFamily === 'default' ? '跟随 Mermaid 默认' : options.fontFamily} · ${options.fontSize}px`
          : String(optionValue(definition.key));
      entry.value.textContent = current;
      entry.menu.replaceChildren();
      for (const [value, label] of definition.values) {
        if (definition.key === 'spacing' || definition.key === 'font') {
          const settingValues =
            value === 'nodeSpacing' || value === 'rankSpacing'
              ? [
                  [30, '30'],
                  [50, '50'],
                  [70, '70'],
                  [100, '100'],
                ]
              : value === 'fontSize'
                ? [
                    [12, '12'],
                    [14, '14'],
                    [16, '16'],
                    [18, '18'],
                    [20, '20'],
                  ]
                : [
                    ['default', '跟随 Mermaid 默认'],
                    ['Arial, sans-serif', 'Arial'],
                    ['Verdana, sans-serif', 'Verdana'],
                    ['monospace', '等宽字体'],
                  ];
          const group = document.createElement('div');
          group.className = 'option-group';
          const heading = document.createElement('span');
          heading.textContent = label;
          group.append(heading);
          for (const [setting, text] of settingValues) {
            const option = document.createElement('button');
            option.textContent = String(text);
            option.classList.toggle('selected', options[value] === setting);
            option.addEventListener('click', () => {
              options[value] = setting;
              vscode.postMessage({
                command: 'setOption',
                option: value,
                value: setting,
              });
              refreshOptionMenus();
              clearTimeout(renderTimer);
              void render();
              hideOptionMenus();
            });
            group.append(option);
          }
          const custom = document.createElement('button');
          custom.textContent = '自定义…';
          custom.addEventListener('click', () => {
            vscode.postMessage({ command: 'editOption', option: value });
            hideOptionMenus();
          });
          group.append(custom);
          entry.menu.append(group);
          continue;
        }
        const option = document.createElement('button');
        option.textContent = label;
        option.classList.toggle('selected', options[definition.key] === value);
        option.addEventListener('click', () => {
          options[definition.key] = value;
          vscode.postMessage({
            command: 'setOption',
            option: definition.key,
            value,
          });
          refreshOptionMenus();
          clearTimeout(renderTimer);
          void render();
          hideOptionMenus();
        });
        entry.menu.append(option);
      }
    }
  };
  for (const definition of optionDefinitions) {
    const item = document.createElement('div');
    item.className = 'more-item';
    const button = document.createElement('button');
    button.className = 'option-toggle';
    button.setAttribute('aria-expanded', 'false');
    const arrow = document.createElement('span');
    arrow.className = 'theme-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.className = 'theme-label';
    label.textContent = definition.label;
    const value = document.createElement('span');
    value.className = 'menu-value';
    button.append(arrow, label, value);
    const menu = document.createElement('div');
    menu.className = 'option-menu';
    menu.hidden = true;
    item.append(button, menu);
    moreMenu.insertBefore(item, openSourceItem);
    optionMenus.set(definition.key, { button, menu, value });
    button.addEventListener('click', () => {
      const opening = menu.hidden;
      hideOptionMenus();
      menu.hidden = !opening;
      button.setAttribute('aria-expanded', String(opening));
      themeMenu.hidden = true;
      curveStyleMenu.hidden = true;
      scrollZoomMenu.hidden = true;
      exportMenu.hidden = true;
      themeButton.setAttribute('aria-expanded', 'false');
      curveStyleButton.setAttribute('aria-expanded', 'false');
      scrollZoomButton.setAttribute('aria-expanded', 'false');
      exportButton.setAttribute('aria-expanded', 'false');
    });
  }
  refreshOptionMenus();
  const iconBase = viewport.dataset.iconBase;
  const iconPacks = new Map();
  const loadIconPack = (pack) => {
    if (!iconPacks.has(pack)) {
      iconPacks.set(
        pack,
        fetch(`${iconBase}/${pack}.json`).then((response) => {
          if (!response.ok) throw new Error(`Could not load ${pack} icons`);
          return response.json();
        }),
      );
    }
    return iconPacks.get(pack);
  };
  const loadDefaultFontAwesome = () =>
    Promise.all([loadIconPack('fa6-solid'), loadIconPack('fa6-regular')]).then(
      ([solid, regular]) => ({
        ...solid,
        icons: { ...solid.icons, ...regular.icons },
      }),
    );
  mermaid.registerIconPacks([
    { name: 'fa', loader: loadDefaultFontAwesome },
    { name: 'fas', loader: () => loadIconPack('fa6-solid') },
    { name: 'far', loader: () => loadIconPack('fa6-regular') },
    { name: 'fab', loader: () => loadIconPack('fa6-brands') },
    {
      name: 'logos',
      loader: () => loadIconPack('logos').then(prepareLogosIcons),
    },
    { name: 'mdi', loader: () => loadIconPack('mdi') },
    { name: 'aws', loader: () => loadIconPack('aws') },
    { name: 'azure', loader: () => loadIconPack('azure') },
    { name: 'gcp', loader: () => loadIconPack('gcp') },
  ]);
  let source = ensureReadableCustomFillText(viewport.dataset.source || '');
  let scrollZoomEnabled = viewport.dataset.scrollZoom === 'true';
  let theme = mermaidThemes.has(viewport.dataset.theme)
    ? viewport.dataset.theme
    : 'neo';
  const curveStyles = new Set([
    'rounded',
    'basis',
    'linear',
    'cardinal',
    'step',
    'monotoneX',
  ]);
  let curveStyle = curveStyles.has(viewport.dataset.curveStyle)
    ? viewport.dataset.curveStyle
    : 'rounded';
  const edgeRoutingForCurve = (curve) => {
    if (curve === 'rounded') return 'rounded';
    if (curve === 'linear') return 'straight';
    if (curve === 'step') return 'stepped';
    return 'curved';
  };
  const mermaidConfig = (layout = 'elk') => ({
    startOnLoad: false,
    securityLevel: 'strict',
    suppressErrorRendering: true,
    theme,
    ...(options.look === 'default' ? {} : { look: options.look }),
    layout,
    ...(options.fontFamily === 'default'
      ? {}
      : { fontFamily: options.fontFamily }),
    fontSize: options.fontSize,
    themeVariables: {
      fontSize: `${options.fontSize}px`,
      ...(options.fontFamily === 'default'
        ? {}
        : { fontFamily: options.fontFamily }),
    },
    flowchart: {
      curve: curveStyle,
      nodeSpacing: options.nodeSpacing,
      rankSpacing: options.rankSpacing,
    },
    layered: { edgeRouting: edgeRoutingForCurve(curveStyle) },
    maxEdges: 1000,
    maxTextSize: 90000,
  });
  let activeLayout = 'elk';
  const applyTheme = (layout = 'elk') => {
    activeLayout = layout;
    document.body.dataset.theme = theme.includes('dark') ? 'dark' : 'light';
    const config = mermaidConfig(layout);
    mermaid.initialize(config);
  };
  const updateMermaidTheme = (nextTheme) => {
    if (theme === nextTheme) return;
    theme = nextTheme;
    document.body.dataset.theme = theme.includes('dark') ? 'dark' : 'light';
    mermaid.initialize(mermaidConfig(activeLayout));
  };
  applyTheme();
  let panEnabled = true;
  document.body.dataset.panEnabled = String(panEnabled);
  document.body.dataset.panDragging = 'false';
  let panzoom;
  let renderVersion = 0;
  let renderTimer;

  const updateZoom = () => {
    zoomLabel.textContent = `${Math.round((panzoom?.getScale() || 1) * 100)}%`;
  };
  const render = async () => {
    const version = ++renderVersion;
    const scale = panzoom?.getScale() || 1;
    const position = panzoom?.getPan() || { x: 0, y: 0 };
    try {
      document.body.dataset.theme = theme.includes('dark') ? 'dark' : 'light';
      const parsed = await mermaid.parse(source);
      if (version !== renderVersion) return;
      const isFlowchart = parsed.diagramType.startsWith('flowchart');
      // Preserve the previous flowchart and other diagram defaults unless a
      // layout is selected explicitly in the preview settings.
      const selectedLayout =
        options.layout === 'auto'
          ? isFlowchart
            ? 'layered'
            : 'elk'
          : options.layout;
      applyTheme(selectedLayout);
      const diagramKey = diagramThemeKeys.find((key) =>
        parsed.diagramType.startsWith(key),
      );
      const scopedTheme = diagramKey && parsed.config?.[diagramKey]?.theme;
      const diagramTheme = mermaidThemes.has(scopedTheme)
        ? scopedTheme
        : mermaidThemes.has(parsed.config?.theme)
          ? parsed.config.theme
          : theme;
      document.body.dataset.theme = diagramTheme.includes('dark')
        ? 'dark'
        : 'light';
      const renderSource = isFlowchart
        ? applyFlowchartDirection(source, options.direction)
        : source;
      const { svg } = await mermaid.render(
        `xmermaid-preview-${version}`,
        renderSource,
      );
      if (version !== renderVersion) return;
      diagram.innerHTML = svg;
      const renderedSvg = diagram.querySelector('svg');
      renderedSvg?.setAttribute('aria-label', 'Mermaid diagram');
      const gradient = renderedSvg?.querySelector(
        `linearGradient[id="${renderedSvg.id}-gradient"]`,
      );
      if (gradient) {
        for (const path of renderedSvg.querySelectorAll(
          '.icon-shape[data-look="neo"] svg path[fill="currentColor"]',
        )) {
          path.setAttribute('fill', `url(#${gradient.id})`);
        }
      }
      if (!panzoom) {
        panzoom = Panzoom(diagram, {
          minScale: 0.5,
          maxScale: 5,
          startScale: 1,
          disablePan: true,
        });
        viewport.addEventListener(
          'wheel',
          (event) => {
            if (!scrollZoomEnabled) return;
            event.preventDefault();
            // Panzoom defaults to a 0.3 step (~10.5% per wheel event).
            // Use a smaller step for finer control, especially on trackpads.
            panzoom.zoomWithWheel(event, { step: 0.05 });
            updateZoom();
          },
          { passive: false },
        );
      }
      panzoom.setOptions({ disablePan: !panEnabled });
      panzoom.zoom(scale, { animate: false });
      panzoom.pan(position.x, position.y, { animate: false });
      updateZoom();
    } catch (error) {
      if (version !== renderVersion) return;
      panzoom?.reset({ animate: false });
      panzoom?.setOptions({ disablePan: true });
      diagram.replaceChildren();
      const message = document.createElement('pre');
      message.className = 'error';
      message.textContent =
        error instanceof Error ? error.message : String(error);
      const errorPanel = document.createElement('section');
      errorPanel.className = 'error-panel';
      const title = document.createElement('strong');
      title.textContent = 'Mermaid syntax error';
      errorPanel.append(title, message);
      diagram.append(errorPanel);
    }
  };
  const scheduleRender = () => {
    ++renderVersion;
    clearTimeout(renderTimer);
    renderTimer = setTimeout(() => void render(), 300);
  };

  panButton.addEventListener('click', () => {
    panEnabled = !panEnabled;
    document.body.dataset.panEnabled = String(panEnabled);
    document.body.dataset.panDragging = 'false';
    panzoom?.setOptions({ disablePan: !panEnabled });
    panButton.setAttribute('aria-pressed', String(panEnabled));
    panButton.title = panEnabled ? 'Disable pan' : 'Enable pan';
    panButton.setAttribute('aria-label', panButton.title);
  });
  diagram.addEventListener('pointerdown', (event) => {
    if (panEnabled && event.pointerType === 'mouse' && event.button === 0) {
      document.body.dataset.panDragging = 'true';
    }
  });
  const stopPanCursor = () => {
    document.body.dataset.panDragging = 'false';
  };
  window.addEventListener('pointerup', stopPanCursor, true);
  window.addEventListener('pointercancel', stopPanCursor, true);
  window.addEventListener('blur', stopPanCursor);
  document.getElementById('zoom-out').addEventListener('click', () => {
    panzoom?.zoomOut();
    updateZoom();
  });
  document.getElementById('zoom-in').addEventListener('click', () => {
    panzoom?.zoomIn();
    updateZoom();
  });
  document.getElementById('reset').addEventListener('click', () => {
    panzoom?.reset({ animate: true });
    updateZoom();
  });
  exportButton.addEventListener('click', () => {
    themeMenu.hidden = true;
    curveStyleMenu.hidden = true;
    scrollZoomMenu.hidden = true;
    themeButton.setAttribute('aria-expanded', 'false');
    curveStyleButton.setAttribute('aria-expanded', 'false');
    scrollZoomButton.setAttribute('aria-expanded', 'false');
    exportMenu.hidden = !exportMenu.hidden;
    exportButton.setAttribute('aria-expanded', String(!exportMenu.hidden));
  });
  moreButton.addEventListener('click', () => {
    moreMenu.hidden = !moreMenu.hidden;
    moreButton.setAttribute('aria-expanded', String(!moreMenu.hidden));
    if (moreMenu.hidden) {
      exportMenu.hidden = true;
      themeMenu.hidden = true;
      curveStyleMenu.hidden = true;
      scrollZoomMenu.hidden = true;
      exportButton.setAttribute('aria-expanded', 'false');
      themeButton.setAttribute('aria-expanded', 'false');
      curveStyleButton.setAttribute('aria-expanded', 'false');
      scrollZoomButton.setAttribute('aria-expanded', 'false');
    }
  });
  const showTheme = () => {
    themeButton.replaceChildren();
    const arrow = document.createElement('span');
    arrow.className = 'theme-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.className = 'theme-label';
    label.textContent = '样式';
    const value = document.createElement('span');
    value.className = 'menu-value';
    value.textContent = theme;
    themeButton.setAttribute('aria-label', `样式设置，当前 ${theme}`);
    themeButton.append(arrow, label, value);
    themeMenu.replaceChildren();
    for (const value of mermaidThemes) {
      const option = document.createElement('button');
      option.textContent = value;
      option.classList.toggle('selected', value === theme);
      option.addEventListener('click', () => {
        vscode.postMessage({ command: 'setTheme', theme: value });
        themeMenu.hidden = true;
        themeButton.setAttribute('aria-expanded', 'false');
      });
      themeMenu.append(option);
    }
  };
  showTheme();
  themeButton.addEventListener('click', () => {
    hideOptionMenus();
    themeMenu.hidden = !themeMenu.hidden;
    curveStyleMenu.hidden = true;
    scrollZoomMenu.hidden = true;
    exportMenu.hidden = true;
    curveStyleButton.setAttribute('aria-expanded', 'false');
    scrollZoomButton.setAttribute('aria-expanded', 'false');
    exportButton.setAttribute('aria-expanded', 'false');
    themeButton.setAttribute('aria-expanded', String(!themeMenu.hidden));
  });
  const curveStyleLabels = new Map([
    ['rounded', '圆角折线'],
    ['basis', '平滑'],
    ['linear', '直线'],
    ['cardinal', '圆滑'],
    ['step', '阶梯'],
    ['monotoneX', '单调曲线'],
  ]);
  const showCurveStyle = () => {
    curveStyleButton.replaceChildren();
    const arrow = document.createElement('span');
    arrow.className = 'theme-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.className = 'theme-label';
    label.textContent = '连线';
    const value = document.createElement('span');
    value.className = 'menu-value';
    value.textContent = curveStyleLabels.get(curveStyle) || curveStyle;
    curveStyleButton.setAttribute(
      'aria-label',
      `连线设置，当前 ${value.textContent}`,
    );
    curveStyleButton.append(arrow, label, value);
    curveStyleMenu.replaceChildren();
    for (const [value, text] of curveStyleLabels) {
      const option = document.createElement('button');
      option.textContent = text;
      option.classList.toggle('selected', value === curveStyle);
      option.addEventListener('click', () => {
        vscode.postMessage({ command: 'setCurveStyle', curveStyle: value });
        curveStyle = value;
        showCurveStyle();
        if (document.body.dataset.empty !== 'true') {
          clearTimeout(renderTimer);
          void render();
        }
        curveStyleMenu.hidden = true;
        curveStyleButton.setAttribute('aria-expanded', 'false');
      });
      curveStyleMenu.append(option);
    }
  };
  showCurveStyle();
  const showScrollZoom = () => {
    scrollZoomButton.replaceChildren();
    const arrow = document.createElement('span');
    arrow.className = 'theme-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.className = 'theme-label';
    label.textContent = '滚轮缩放';
    const value = document.createElement('span');
    value.className = 'menu-value';
    value.textContent = scrollZoomEnabled ? '是' : '否';
    scrollZoomButton.setAttribute(
      'aria-label',
      `滚轮缩放，当前${value.textContent}`,
    );
    scrollZoomButton.append(arrow, label, value);
    scrollZoomMenu.replaceChildren();
    for (const [enabled, text] of [
      [true, '是'],
      [false, '否'],
    ]) {
      const option = document.createElement('button');
      option.textContent = text;
      option.classList.toggle('selected', enabled === scrollZoomEnabled);
      option.addEventListener('click', () => {
        vscode.postMessage({ command: 'setScrollZoom', enabled });
        scrollZoomMenu.hidden = true;
        scrollZoomButton.setAttribute('aria-expanded', 'false');
      });
      scrollZoomMenu.append(option);
    }
  };
  showScrollZoom();
  scrollZoomButton.addEventListener('click', () => {
    hideOptionMenus();
    scrollZoomMenu.hidden = !scrollZoomMenu.hidden;
    themeMenu.hidden = true;
    curveStyleMenu.hidden = true;
    exportMenu.hidden = true;
    themeButton.setAttribute('aria-expanded', 'false');
    curveStyleButton.setAttribute('aria-expanded', 'false');
    exportButton.setAttribute('aria-expanded', 'false');
    scrollZoomButton.setAttribute(
      'aria-expanded',
      String(!scrollZoomMenu.hidden),
    );
  });
  curveStyleButton.addEventListener('click', () => {
    hideOptionMenus();
    curveStyleMenu.hidden = !curveStyleMenu.hidden;
    themeMenu.hidden = true;
    scrollZoomMenu.hidden = true;
    exportMenu.hidden = true;
    themeButton.setAttribute('aria-expanded', 'false');
    scrollZoomButton.setAttribute('aria-expanded', 'false');
    exportButton.setAttribute('aria-expanded', 'false');
    curveStyleButton.setAttribute(
      'aria-expanded',
      String(!curveStyleMenu.hidden),
    );
  });
  document.addEventListener('click', (event) => {
    if (!event.target.closest('.more-control')) {
      hideOptionMenus();
      exportMenu.hidden = true;
      exportButton.setAttribute('aria-expanded', 'false');
      themeMenu.hidden = true;
      themeButton.setAttribute('aria-expanded', 'false');
      curveStyleMenu.hidden = true;
      curveStyleButton.setAttribute('aria-expanded', 'false');
      scrollZoomMenu.hidden = true;
      scrollZoomButton.setAttribute('aria-expanded', 'false');
      moreMenu.hidden = true;
      moreButton.setAttribute('aria-expanded', 'false');
    }
  });
  exportMenu.addEventListener('click', async (event) => {
    const format = event.target.closest('[data-format]')?.dataset.format;
    if (!format) return;
    exportMenu.hidden = true;
    exportButton.setAttribute('aria-expanded', 'false');
    const svg = diagram.querySelector('svg');
    if (!svg) return;
    try {
      const clone = svg.cloneNode(true);
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      const xml = new XMLSerializer().serializeToString(clone);
      if (format === 'svg') {
        vscode.postMessage({
          command: 'exportImage',
          format,
          data: btoa(unescape(encodeURIComponent(xml))),
        });
      } else {
        const image = new Image();
        const url = URL.createObjectURL(
          new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }),
        );
        try {
          await new Promise((resolve, reject) => {
            image.onload = resolve;
            image.onerror = reject;
            image.src = url;
          });
          const box = svg.getBBox();
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.ceil(box.width || image.width)) * 2;
          canvas.height =
            Math.max(1, Math.ceil(box.height || image.height)) * 2;
          const context = canvas.getContext('2d');
          context.fillStyle = getComputedStyle(document.body).backgroundColor;
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          vscode.postMessage({
            command: 'exportImage',
            format,
            data: canvas.toDataURL('image/png').split(',')[1],
          });
        } finally {
          URL.revokeObjectURL(url);
        }
      }
    } catch (error) {
      vscode.postMessage({
        command: 'exportError',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  });
  window.addEventListener('message', (event) => {
    if (event.data?.command === 'clearSource') {
      source = '';
      clearTimeout(renderTimer);
      ++renderVersion;
      panzoom?.reset({ animate: false });
      document.body.dataset.empty = 'true';
      diagram.replaceChildren();
      const emptyState = document.createElement('section');
      emptyState.className = 'empty-state';
      emptyState.setAttribute('role', 'status');
      const title = document.createElement('strong');
      title.textContent = '没有打开的 Mermaid 文件';
      const guidance = document.createElement('p');
      guidance.textContent = '打开或创建一个 .mmd 文件，预览会自动显示图表。';
      emptyState.append(title, guidance);
      diagram.append(emptyState);
    } else if (
      event.data?.command === 'updateScrollZoom' &&
      typeof event.data.enabled === 'boolean'
    ) {
      scrollZoomEnabled = event.data.enabled;
      viewport.dataset.scrollZoom = String(scrollZoomEnabled);
      showScrollZoom();
    } else if (
      event.data?.command === 'syncState' &&
      mermaidThemes.has(event.data.theme) &&
      curveStyles.has(event.data.curveStyle) &&
      event.data.options &&
      [
        'look',
        'layout',
        'direction',
        'nodeSpacing',
        'rankSpacing',
        'fontFamily',
        'fontSize',
      ].every((key) => key in event.data.options) &&
      typeof event.data.source === 'string'
    ) {
      if (
        theme === event.data.theme &&
        curveStyle === event.data.curveStyle &&
        JSON.stringify(options) === JSON.stringify(event.data.options) &&
        source === event.data.source &&
        document.body.dataset.empty !== 'true'
      ) {
        return;
      }
      document.body.dataset.empty = 'false';
      options = event.data.options;
      updateMermaidTheme(event.data.theme);
      curveStyle = event.data.curveStyle;
      showTheme();
      showCurveStyle();
      refreshOptionMenus();
      source = ensureReadableCustomFillText(event.data.source);
      clearTimeout(renderTimer);
      void render();
    } else if (
      event.data?.command === 'updateSource' &&
      typeof event.data.source === 'string'
    ) {
      document.body.dataset.empty = 'false';
      source = ensureReadableCustomFillText(event.data.source);
      scheduleRender();
    } else if (
      event.data?.command === 'updateTheme' &&
      mermaidThemes.has(event.data.theme)
    ) {
      updateMermaidTheme(event.data.theme);
      showTheme();
      if (document.body.dataset.empty === 'true') return;
      clearTimeout(renderTimer);
      void render();
    } else if (
      event.data?.command === 'updateCurveStyle' &&
      curveStyles.has(event.data.curveStyle)
    ) {
      if (curveStyle === event.data.curveStyle) return;
      curveStyle = event.data.curveStyle;
      showCurveStyle();
      if (document.body.dataset.empty === 'true') return;
      clearTimeout(renderTimer);
      void render();
    } else if (
      event.data?.command === 'updateOptions' &&
      event.data.options &&
      [
        'look',
        'layout',
        'direction',
        'nodeSpacing',
        'rankSpacing',
        'fontFamily',
        'fontSize',
      ].every((key) => key in event.data.options)
    ) {
      options = event.data.options;
      refreshOptionMenus();
      if (document.body.dataset.empty === 'true') return;
      clearTimeout(renderTimer);
      void render();
    }
  });
  void render();
  vscode.postMessage({ command: 'ready' });
});
