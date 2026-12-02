import * as vscode from 'vscode';

export const SIDE_PANEL_VIEW_ID = 'xmermaid-preview.sidePanelView';
const LOCKED_CONTEXT = 'xmermaid-preview.sidePanelLocked';
const HAS_SOURCE_CONTEXT = 'xmermaid-preview.sidePanelHasSource';

function isMermaidDocument(document: vscode.TextDocument): boolean {
  return document.languageId === 'mermaid' || /\.mmd$/i.test(document.fileName);
}

type WebviewTarget = vscode.WebviewPanel | vscode.WebviewView;

const MERMAID_THEMES = new Set([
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
const MERMAID_CURVES = new Set([
  'rounded',
  'basis',
  'linear',
  'cardinal',
  'step',
  'monotoneX',
]);
const MERMAID_LOOKS = new Set(['default', 'classic', 'handDrawn']);
const MERMAID_LAYOUTS = new Set(['auto', 'elk', 'dagre', 'layered']);
const FLOWCHART_DIRECTIONS = new Set(['TB', 'BT', 'LR', 'RL']);

type PreviewOptions = {
  look: string;
  layout: string;
  nodeSpacing: number;
  rankSpacing: number;
  direction: string;
  fontFamily: string;
  fontSize: number;
};

function previewOptions(sourceUri?: vscode.Uri): PreviewOptions {
  const configuration = vscode.workspace.getConfiguration(
    'mermaid.vscode',
    sourceUri,
  );
  const look = configuration.get<string>('look', 'default');
  const layout = configuration.get<string>('layout', 'auto');
  const direction = configuration.get<string>('direction', 'TB');
  const nodeSpacing = configuration.get<number>('nodeSpacing', 50);
  const rankSpacing = configuration.get<number>('rankSpacing', 50);
  const fontSize = configuration.get<number>('fontSize', 16);
  const fontFamily = configuration.get<string>('fontFamily', 'default');
  return {
    look: MERMAID_LOOKS.has(look) ? look : 'default',
    layout: MERMAID_LAYOUTS.has(layout) ? layout : 'auto',
    nodeSpacing: Number.isInteger(nodeSpacing) ? nodeSpacing : 50,
    rankSpacing: Number.isInteger(rankSpacing) ? rankSpacing : 50,
    direction: FLOWCHART_DIRECTIONS.has(direction) ? direction : 'TB',
    fontFamily:
      fontFamily === 'default' ||
      (/^[\p{L}\p{N}\s,'"-]+$/u.test(fontFamily) && fontFamily.length <= 120)
        ? fontFamily
        : 'default',
    fontSize: Number.isInteger(fontSize) ? fontSize : 16,
  };
}

function previewTheme(sourceUri?: vscode.Uri): string {
  const configured = vscode.workspace
    .getConfiguration('mermaid.vscode', sourceUri)
    .get<string>('theme', 'neo');
  return MERMAID_THEMES.has(configured) ? configured : 'neo';
}

function previewCurve(sourceUri?: vscode.Uri): string {
  const configured = vscode.workspace
    .getConfiguration('mermaid.vscode', sourceUri)
    .get<string>('curveStyle', 'rounded');
  return MERMAID_CURVES.has(configured) ? configured : 'rounded';
}

export default class PreviewProvider implements vscode.WebviewViewProvider {
  private readonly panels = new Map<string, vscode.WebviewPanel>();
  private readonly initializedWebviews = new WeakSet<object>();
  private sidePanel: vscode.WebviewView | undefined;
  private sidePanelSource: vscode.Uri | undefined;
  private sidePanelLocked = false;

  constructor(private readonly context: vscode.ExtensionContext) {}

  public async openPreview(
    uri: vscode.Uri | undefined,
    beside: boolean,
  ): Promise<void> {
    const sourceUri = uri ?? vscode.window.activeTextEditor?.document.uri;
    if (!sourceUri) {
      return;
    }
    const document = await vscode.workspace.openTextDocument(sourceUri);
    if (!isMermaidDocument(document)) {
      return;
    }
    const key = sourceUri.toString();
    let panel = this.panels.get(key);
    if (panel) {
      panel.reveal(
        beside ? vscode.ViewColumn.Beside : vscode.ViewColumn.Active,
      );
    } else {
      panel = vscode.window.createWebviewPanel(
        'xmermaid-preview.preview',
        `${sourceUri.path.split('/').filter(Boolean).pop() || 'Mermaid'} Preview`,
        beside ? vscode.ViewColumn.Beside : vscode.ViewColumn.Active,
        {
          enableScripts: true,
          localResourceRoots: [this.context.extensionUri],
        },
      );
      this.panels.set(key, panel);
      panel.onDidDispose(() => this.panels.delete(key));
      const createdPanel = panel;
      panel.webview.onDidReceiveMessage((message: unknown) => {
        if ((message as { command?: unknown } | null)?.command === 'ready') {
          void this.syncPanel(createdPanel, sourceUri);
        } else {
          void this.handleMessage(sourceUri, message);
        }
      });
    }
    this.render(panel, document);
  }

  public async openPreviewInSidePanel(uri?: vscode.Uri): Promise<void> {
    const sourceUri = uri ?? vscode.window.activeTextEditor?.document.uri;
    if (!sourceUri) {
      return;
    }
    const document = await vscode.workspace.openTextDocument(sourceUri);
    if (!isMermaidDocument(document)) {
      return;
    }
    if (!this.sidePanelLocked || !this.sidePanelSource) {
      this.sidePanelSource = sourceUri;
    }
    await this.updateSidePanelContext();
    await vscode.commands.executeCommand(`${SIDE_PANEL_VIEW_ID}.focus`);
    if (this.sidePanel) {
      const panelDocument = await vscode.workspace.openTextDocument(
        this.sidePanelSource ?? sourceUri,
      );
      this.render(this.sidePanel, panelDocument);
    }
  }

  public resolveWebviewView(view: vscode.WebviewView): void {
    this.sidePanel = view;
    view.webview.options = {
      enableScripts: true,
      localResourceRoots: [this.context.extensionUri],
    };
    view.webview.onDidReceiveMessage((message: unknown) => {
      if ((message as { command?: unknown } | null)?.command === 'ready') {
        if (this.sidePanelSource) {
          void this.syncSidePanel(this.sidePanelSource);
        } else {
          void view.webview.postMessage({ command: 'clearSource' });
        }
        return;
      }
      if (this.sidePanelSource) {
        void this.handleMessage(this.sidePanelSource, message);
      }
    });
    view.onDidChangeVisibility(() => {
      if (view.visible) {
        void this.refreshSidePanel();
      }
    });
    view.onDidDispose(() => {
      if (this.sidePanel === view) {
        this.sidePanel = undefined;
      }
    });
    const activeDocument = vscode.window.activeTextEditor?.document;
    if (
      !this.sidePanelSource &&
      activeDocument &&
      isMermaidDocument(activeDocument)
    ) {
      this.sidePanelSource = activeDocument.uri;
    }
    if (this.sidePanelSource) {
      void this.refreshSidePanel();
    } else {
      this.showSidePanelEmptyState(view);
    }
    void this.updateSidePanelContext();
  }

  public updateDocument(document: vscode.TextDocument): void {
    if (!isMermaidDocument(document)) {
      return;
    }
    const source = document.uri.toString();
    const panel = this.panels.get(source);
    if (panel) {
      void panel.webview.postMessage({
        command: 'updateSource',
        source: document.getText(),
      });
    }
    if (this.sidePanelSource?.toString() === source && this.sidePanel) {
      void this.sidePanel.webview.postMessage({
        command: 'updateSource',
        source: document.getText(),
      });
    }
  }

  public updateTheme(): void {
    for (const [source, panel] of this.panels) {
      void panel.webview.postMessage({
        command: 'updateTheme',
        theme: previewTheme(vscode.Uri.parse(source)),
      });
    }
    if (this.sidePanel && this.sidePanelSource) {
      void this.sidePanel.webview.postMessage({
        command: 'updateTheme',
        theme: previewTheme(this.sidePanelSource),
      });
    }
  }

  public updateCurveStyle(): void {
    for (const [source, panel] of this.panels) {
      void panel.webview.postMessage({
        command: 'updateCurveStyle',
        curveStyle: previewCurve(vscode.Uri.parse(source)),
      });
    }
    if (this.sidePanel && this.sidePanelSource) {
      void this.sidePanel.webview.postMessage({
        command: 'updateCurveStyle',
        curveStyle: previewCurve(this.sidePanelSource),
      });
    }
  }

  public updateOptions(): void {
    for (const [source, panel] of this.panels) {
      void panel.webview.postMessage({
        command: 'updateOptions',
        options: previewOptions(vscode.Uri.parse(source)),
      });
    }
    if (this.sidePanel && this.sidePanelSource) {
      void this.sidePanel.webview.postMessage({
        command: 'updateOptions',
        options: previewOptions(this.sidePanelSource),
      });
    }
  }

  public updateScrollZoom(): void {
    const enabled = vscode.workspace
      .getConfiguration('mermaid.vscode')
      .get<boolean>('scrollZoom', false);
    for (const panel of this.panels.values()) {
      void panel.webview.postMessage({ command: 'updateScrollZoom', enabled });
    }
    if (this.sidePanel) {
      void this.sidePanel.webview.postMessage({
        command: 'updateScrollZoom',
        enabled,
      });
    }
  }

  public async onActiveEditorChanged(
    editor: vscode.TextEditor | undefined,
  ): Promise<void> {
    if (this.sidePanelLocked) {
      return;
    }
    if (!editor || !isMermaidDocument(editor.document)) {
      const sourceUri = this.sidePanelSource;
      if (sourceUri) {
        await this.clearSidePanelSource(sourceUri);
      } else if (this.sidePanel) {
        this.showSidePanelEmptyState(this.sidePanel);
      }
      return;
    }
    this.sidePanelSource = editor.document.uri;
    await this.updateSidePanelContext();
    if (this.sidePanelSource?.toString() === editor.document.uri.toString()) {
      this.renderSidePanel(editor.document);
    }
  }

  public async onFilesDeleted(files: readonly vscode.Uri[]): Promise<void> {
    const sourceUri = this.sidePanelSource;
    if (
      sourceUri &&
      files.some(
        (deletedUri) =>
          deletedUri.scheme === sourceUri.scheme &&
          deletedUri.authority === sourceUri.authority &&
          (deletedUri.path === sourceUri.path ||
            sourceUri.path.startsWith(
              `${deletedUri.path.replace(/\/$/, '')}/`,
            )),
      )
    ) {
      this.sidePanelLocked = false;
      await this.clearSidePanelSource(sourceUri);
    }
  }

  public async setSidePanelLock(locked: boolean): Promise<void> {
    this.sidePanelLocked = locked;
    await this.updateSidePanelContext();
    if (!locked) {
      await this.onActiveEditorChanged(vscode.window.activeTextEditor);
    }
  }

  public toggleSidePanelLock(): Promise<void> {
    return this.setSidePanelLock(!this.sidePanelLocked);
  }

  public async refreshSidePanel(): Promise<void> {
    if (!this.sidePanelSource || !this.sidePanel) {
      return;
    }
    const sourceUri = this.sidePanelSource;
    const view = this.sidePanel;
    try {
      const document = await vscode.workspace.openTextDocument(sourceUri);
      if (
        this.sidePanelSource?.toString() !== sourceUri.toString() ||
        this.sidePanel !== view
      ) {
        return;
      }
      if (isMermaidDocument(document)) {
        this.renderSidePanel(document);
      } else {
        await this.clearSidePanelSource(sourceUri);
      }
    } catch {
      await this.clearSidePanelSource(sourceUri);
    }
  }

  public async openSidePanelSourceInEditor(): Promise<void> {
    const sourceUri = this.sidePanelSource;
    if (!sourceUri) {
      return;
    }
    try {
      const document = await vscode.workspace.openTextDocument(sourceUri);
      await vscode.window.showTextDocument(document, { preview: false });
    } catch {
      await this.clearSidePanelSource(sourceUri);
    }
  }

  public async popOutSidePanelPreview(): Promise<void> {
    const sourceUri = this.sidePanelSource;
    if (!sourceUri) {
      return;
    }
    try {
      await this.openPreview(sourceUri, true);
    } catch {
      await this.clearSidePanelSource(sourceUri);
    }
  }

  private renderSidePanel(document: vscode.TextDocument): void {
    if (this.sidePanel) {
      this.render(this.sidePanel, document);
    }
  }

  private showSidePanelEmptyState(view: vscode.WebviewView): void {
    if (this.initializedWebviews.has(view.webview)) {
      void view.webview.postMessage({ command: 'clearSource' });
      return;
    }
    const style = view.webview.asWebviewUri(
      vscode.Uri.joinPath(
        this.context.extensionUri,
        'out',
        'webview',
        'preview.css',
      ),
    );
    const dark = previewTheme().includes('dark');
    view.webview.html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${view.webview.cspSource}; font-src ${view.webview.cspSource} data:;"><link rel="stylesheet" href="${style}"></head><body data-theme="${dark ? 'dark' : 'light'}" data-empty="true"><main id="viewport"><div id="diagram"><section class="empty-state" role="status"><strong>没有打开的 Mermaid 文件</strong><p>打开或创建一个 .mmd 文件，预览会自动显示图表。</p></section></div></main></body></html>`;
  }

  private async syncPanel(
    panel: vscode.WebviewPanel,
    sourceUri: vscode.Uri,
  ): Promise<void> {
    try {
      const document = await vscode.workspace.openTextDocument(sourceUri);
      if (this.panels.get(sourceUri.toString()) !== panel) {
        return;
      }
      await panel.webview.postMessage({
        command: 'syncState',
        theme: previewTheme(sourceUri),
        curveStyle: previewCurve(sourceUri),
        options: previewOptions(sourceUri),
        source: document.getText(),
      });
    } catch {
      /* The source may have been deleted while the preview was hidden. */
    }
  }

  private async syncSidePanel(sourceUri: vscode.Uri): Promise<void> {
    try {
      const document = await vscode.workspace.openTextDocument(sourceUri);
      if (this.sidePanelSource?.toString() !== sourceUri.toString()) {
        return;
      }
      await this.sidePanel?.webview.postMessage({
        command: 'syncState',
        theme: previewTheme(sourceUri),
        curveStyle: previewCurve(sourceUri),
        options: previewOptions(sourceUri),
        source: document.getText(),
      });
    } catch {
      await this.clearSidePanelSource(sourceUri);
    }
  }

  private render(target: WebviewTarget, document: vscode.TextDocument): void {
    const source = document
      .getText()
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
    if (this.initializedWebviews.has(target.webview)) {
      void target.webview.postMessage({
        command: 'syncState',
        theme: previewTheme(document.uri),
        curveStyle: previewCurve(document.uri),
        options: previewOptions(document.uri),
        source: document.getText(),
      });
      return;
    }
    this.initializedWebviews.add(target.webview);
    const script = target.webview.asWebviewUri(
      vscode.Uri.joinPath(
        this.context.extensionUri,
        'out',
        'webview',
        'mermaid.js',
      ),
    );
    const style = target.webview.asWebviewUri(
      vscode.Uri.joinPath(
        this.context.extensionUri,
        'out',
        'webview',
        'preview.css',
      ),
    );
    const iconBase = target.webview.asWebviewUri(
      vscode.Uri.joinPath(this.context.extensionUri, 'out', 'webview', 'icons'),
    );
    const nonce = [...Array(32)]
      .map(() => Math.random().toString(36)[2])
      .join('');
    const scrollZoom = vscode.workspace
      .getConfiguration('mermaid.vscode')
      .get<boolean>('scrollZoom', false);
    const theme = previewTheme(document.uri);
    const curveStyle = previewCurve(document.uri);
    const dark = theme.includes('dark');
    target.webview.html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; connect-src ${target.webview.cspSource}; style-src ${target.webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}' ${target.webview.cspSource}; font-src ${target.webview.cspSource} data:;"><style>html,body{margin:0;width:100%;height:100%;background:${dark ? '#1e1e1e' : '#fff'};color:${dark ? '#d2d2d2' : '#50545c'}}</style><link rel="stylesheet" href="${style}"><script nonce="${nonce}" defer src="${script}"></script></head><body data-theme="${dark ? 'dark' : 'light'}"><main id="viewport" data-theme="${theme}" data-curve-style="${curveStyle}" data-scroll-zoom="${scrollZoom}" data-icon-base="${iconBase}" data-source="${source}"><div id="diagram" aria-live="polite"><div class="render-status" role="status">Rendering diagram…</div></div></main><div class="view-controls"><button id="pan" title="Enable pan" aria-label="Enable pan" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 12V6a1.5 1.5 0 0 1 3 0v4-6a1.5 1.5 0 0 1 3 0v6-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v7c0 4-2 6-6 6h-2c-2 0-3-1-4-3l-3-4c-1-2 1-3 2-2l1 1"/></svg></button><button id="reset" title="Fit diagram" aria-label="Fit diagram"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4H5v3m11-3h3v3M5 17v3h3m11-3v3h-3"/></svg></button><button id="zoom-out" title="Zoom out" aria-label="Zoom out"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M5 10h10m1 6 6 6"/></svg></button><button id="zoom-in" title="Zoom in" aria-label="Zoom in"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M5 10h10m-5-5v10m6 1 6 6"/></svg></button><span id="zoom-label">100%</span><div class="more-control"><button id="more-toggle" title="更多" aria-label="更多" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="12" cy="19" r="1.7"/></svg></button><div id="more-menu" hidden><div class="more-item"><button id="theme-toggle" title="样式设置" aria-label="样式设置" aria-expanded="false">${theme}⌄</button><div id="theme-menu" hidden></div></div><div class="more-item"><button id="curve-style-toggle" title="连线设置" aria-label="连线设置" aria-expanded="false"></button><div id="curve-style-menu" hidden></div></div><div class="more-item"><button id="export" title="导出图表" aria-label="导出图表" aria-expanded="false"><span class="theme-arrow" aria-hidden="true"></span><span>导出</span></button><div id="export-menu" hidden><button data-format="png">Image as PNG</button><button data-format="svg">Image as SVG</button></div></div></div></div></div></body></html>`;
  }

  private async clearSidePanelSource(sourceUri: vscode.Uri): Promise<void> {
    if (this.sidePanelSource?.toString() !== sourceUri.toString()) {
      return;
    }
    this.sidePanelSource = undefined;
    void this.sidePanel?.webview.postMessage({ command: 'clearSource' });
    await this.updateSidePanelContext();
  }

  private async handleMessage(
    sourceUri: vscode.Uri,
    raw: unknown,
  ): Promise<void> {
    const message = raw as {
      command?: unknown;
      theme?: unknown;
      curveStyle?: unknown;
      enabled?: unknown;
      option?: unknown;
      value?: unknown;
      format?: unknown;
      data?: unknown;
      message?: unknown;
    } | null;
    if (
      message?.command === 'setTheme' &&
      typeof message.theme === 'string' &&
      MERMAID_THEMES.has(message.theme)
    ) {
      const configuration = vscode.workspace.getConfiguration(
        'mermaid.vscode',
        sourceUri,
      );
      const existingValue = configuration.inspect<string>('theme');
      const target =
        existingValue?.workspaceFolderValue !== undefined
          ? vscode.ConfigurationTarget.WorkspaceFolder
          : existingValue?.workspaceValue !== undefined
            ? vscode.ConfigurationTarget.Workspace
            : vscode.ConfigurationTarget.Global;
      await configuration.update('theme', message.theme, target);
      return;
    }
    if (
      message?.command === 'setCurveStyle' &&
      typeof message.curveStyle === 'string' &&
      MERMAID_CURVES.has(message.curveStyle)
    ) {
      const configuration = vscode.workspace.getConfiguration(
        'mermaid.vscode',
        sourceUri,
      );
      const existingValue = configuration.inspect<string>('curveStyle');
      const target =
        existingValue?.workspaceFolderValue !== undefined
          ? vscode.ConfigurationTarget.WorkspaceFolder
          : existingValue?.workspaceValue !== undefined
            ? vscode.ConfigurationTarget.Workspace
            : vscode.ConfigurationTarget.Global;
      await configuration.update('curveStyle', message.curveStyle, target);
      return;
    }
    if (
      message?.command === 'setScrollZoom' &&
      typeof message.enabled === 'boolean'
    ) {
      const configuration = vscode.workspace.getConfiguration('mermaid.vscode');
      const existingValue = configuration.inspect<boolean>('scrollZoom');
      const target =
        existingValue?.workspaceValue !== undefined
          ? vscode.ConfigurationTarget.Workspace
          : vscode.ConfigurationTarget.Global;
      await configuration.update('scrollZoom', message.enabled, target);
      return;
    }
    if (
      message?.command === 'editOption' &&
      typeof message.option === 'string'
    ) {
      const option = message.option;
      const settings: Record<
        string,
        { title: string; value: string; validate: (value: string) => boolean }
      > = {
        fontFamily: {
          title: 'Mermaid 字体族',
          value:
            previewOptions(sourceUri).fontFamily === 'default'
              ? ''
              : previewOptions(sourceUri).fontFamily,
          validate: (value) =>
            value.trim() === 'default' ||
            (/^[\p{L}\p{N}\s,'"-]+$/u.test(value) && value.length <= 120),
        },
        fontSize: {
          title: 'Mermaid 字号（8–48）',
          value: String(previewOptions(sourceUri).fontSize),
          validate: (value) =>
            Number.isInteger(Number(value)) &&
            Number(value) >= 8 &&
            Number(value) <= 48,
        },
        nodeSpacing: {
          title: '节点间距（0–300）',
          value: String(previewOptions(sourceUri).nodeSpacing),
          validate: (value) =>
            Number.isInteger(Number(value)) &&
            Number(value) >= 0 &&
            Number(value) <= 300,
        },
        rankSpacing: {
          title: '层级间距（0–300）',
          value: String(previewOptions(sourceUri).rankSpacing),
          validate: (value) =>
            Number.isInteger(Number(value)) &&
            Number(value) >= 0 &&
            Number(value) <= 300,
        },
      };
      const setting = settings[option];
      if (!setting) {
        return;
      }
      const value = await vscode.window.showInputBox({
        title: setting.title,
        value: setting.value,
        placeHolder:
          option === 'fontFamily'
            ? '输入字体族；输入 default 跟随 Mermaid 默认'
            : undefined,
        validateInput: (input) =>
          setting.validate(input) ? undefined : '请输入有效值。',
      });
      if (value !== undefined) {
        await this.updatePreviewOption(
          sourceUri,
          option,
          option === 'fontFamily' ? value.trim() : Number(value),
        );
      }
      return;
    }
    if (
      message?.command === 'setOption' &&
      typeof message.option === 'string'
    ) {
      const option = message.option;
      const validOptions: Record<string, (value: unknown) => boolean> = {
        look: (value) => typeof value === 'string' && MERMAID_LOOKS.has(value),
        layout: (value) =>
          typeof value === 'string' && MERMAID_LAYOUTS.has(value),
        direction: (value) =>
          typeof value === 'string' && FLOWCHART_DIRECTIONS.has(value),
        nodeSpacing: (value) =>
          Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 300,
        rankSpacing: (value) =>
          Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 300,
        fontFamily: (value) =>
          typeof value === 'string' &&
          (value.trim() === 'default' ||
            (/^[\p{L}\p{N}\s,'"-]+$/u.test(value.trim()) &&
              value.length <= 120)),
        fontSize: (value) =>
          Number.isInteger(value) && Number(value) >= 8 && Number(value) <= 48,
      };
      if (validOptions[option]?.(message.value)) {
        await this.updatePreviewOption(
          sourceUri,
          option,
          message.value as string | number,
        );
      }
      return;
    }
    if (message?.command === 'syncSource') {
      await vscode.window.showTextDocument(sourceUri, { preview: false });
      return;
    }
    if (
      message?.command === 'exportError' &&
      typeof message.message === 'string'
    ) {
      void vscode.window.showErrorMessage(
        `Could not export diagram: ${message.message}`,
      );
      return;
    }
    if (
      message?.command !== 'exportImage' ||
      !['png', 'svg'].includes(String(message.format)) ||
      typeof message.data !== 'string'
    ) {
      return;
    }
    const format = message.format as 'png' | 'svg';
    const basename =
      sourceUri.path
        .split('/')
        .pop()
        ?.replace(/\.mmd$/i, '') || 'diagram';
    const destination = await vscode.window.showSaveDialog({
      defaultUri: sourceUri.with({
        path: sourceUri.path.replace(/[^/]+$/, `${basename}.${format}`),
      }),
      filters: { [format.toUpperCase()]: [format] },
      saveLabel: `Export ${format.toUpperCase()}`,
    });
    if (!destination) {
      return;
    }
    try {
      await vscode.workspace.fs.writeFile(
        destination,
        Buffer.from(message.data, 'base64'),
      );
    } catch (error) {
      void vscode.window.showErrorMessage(
        `Could not export diagram: ${String(error)}`,
      );
    }
  }

  private async updatePreviewOption(
    sourceUri: vscode.Uri,
    option: string,
    value: string | number,
  ): Promise<void> {
    const configuration = vscode.workspace.getConfiguration(
      'mermaid.vscode',
      sourceUri,
    );
    const existingValue = configuration.inspect(option);
    const target =
      existingValue?.workspaceFolderValue !== undefined
        ? vscode.ConfigurationTarget.WorkspaceFolder
        : existingValue?.workspaceValue !== undefined
          ? vscode.ConfigurationTarget.Workspace
          : vscode.ConfigurationTarget.Global;
    await configuration.update(option, value, target);
  }

  private async updateSidePanelContext(): Promise<void> {
    await vscode.commands.executeCommand(
      'setContext',
      LOCKED_CONTEXT,
      this.sidePanelLocked,
    );
    await vscode.commands.executeCommand(
      'setContext',
      HAS_SOURCE_CONTEXT,
      !!this.sidePanelSource,
    );
  }
}
