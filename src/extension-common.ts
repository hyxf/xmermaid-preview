import * as vscode from 'vscode';
import PreviewProvider, { SIDE_PANEL_VIEW_ID } from './preview-provider';
import { activateUpdateFeature } from './features/update/updateFeature';

export function activate(context: vscode.ExtensionContext): void {
  activateUpdateFeature(context);
  const previewProvider = new PreviewProvider(context);
  const viewOptions = { webviewOptions: { retainContextWhenHidden: true } };

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(
      SIDE_PANEL_VIEW_ID,
      previewProvider,
      viewOptions,
    ),
    vscode.commands.registerCommand(
      'xmermaid-preview.openPreview',
      (uri?: vscode.Uri) => previewProvider.openPreview(uri, false),
    ),
    vscode.commands.registerCommand(
      'xmermaid-preview.openPreviewToTheSide',
      (uri?: vscode.Uri) => previewProvider.openPreview(uri, true),
    ),
    vscode.commands.registerCommand(
      'xmermaid-preview.openPreviewInSidePanel',
      (uri?: vscode.Uri) => previewProvider.openPreviewInSidePanel(uri),
    ),
    vscode.commands.registerCommand(
      'xmermaid-preview.toggleSidePanelPreviewLock',
      () => previewProvider.toggleSidePanelLock(),
    ),
    vscode.commands.registerCommand(
      'xmermaid-preview.lockSidePanelPreview',
      () => previewProvider.setSidePanelLock(true),
    ),
    vscode.commands.registerCommand(
      'xmermaid-preview.unlockSidePanelPreview',
      () => previewProvider.setSidePanelLock(false),
    ),
    vscode.commands.registerCommand(
      'xmermaid-preview.refreshSidePanelPreview',
      () => previewProvider.refreshSidePanel(),
    ),
    vscode.commands.registerCommand(
      'xmermaid-preview.openSidePanelSourceInEditor',
      () => previewProvider.openSidePanelSourceInEditor(),
    ),
    vscode.commands.registerCommand(
      'xmermaid-preview.popOutSidePanelPreviewToEditor',
      () => previewProvider.popOutSidePanelPreview(),
    ),
    vscode.workspace.onDidChangeTextDocument((event) =>
      previewProvider.updateDocument(event.document),
    ),
    vscode.workspace.onDidDeleteFiles((event) =>
      previewProvider.onFilesDeleted(event.files),
    ),
    vscode.window.onDidChangeActiveTextEditor((editor) =>
      previewProvider.onActiveEditorChanged(editor),
    ),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('mermaid.vscode.scrollZoom')) {
        previewProvider.updateScrollZoom();
      }
    }),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('mermaid.vscode.theme')) {
        previewProvider.updateTheme();
      }
    }),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('mermaid.vscode.curveStyle')) {
        previewProvider.updateCurveStyle();
      }
    }),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (
        [
          'look',
          'layout',
          'nodeSpacing',
          'rankSpacing',
          'direction',
          'fontFamily',
          'fontSize',
        ].some((key) => event.affectsConfiguration(`mermaid.vscode.${key}`))
      ) {
        previewProvider.updateOptions();
      }
    }),
  );
}
