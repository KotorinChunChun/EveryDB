import { invoke as tauriInvoke } from "@tauri-apps/api/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

import html from "../../index.html?raw";
import { confirmDelete, promptUrlInput } from "./dom";
import { appState, refreshSourcesList } from "./state";
import { mountContextMenus } from "../features/menus/context-menus";
import { mountSimplePickerDialogs } from "./simple-picker-dialogs";
import { mountConnectionChooser } from "../features/source-editor/connection-chooser";
import { CONNECTION_KIND_OPTIONS } from "../features/source-editor/connection-kinds";
import { mountSearchControllerFromDom } from "../features/search/controller";
import { mountGridView } from "../features/grid/view";
import { mountExportDialog } from "../features/export/dialog";
import { save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";

const invokeMock = vi.mocked(tauriInvoke);

function installDialogPolyfill(): void {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.removeAttribute("open");
      this.dispatchEvent(new Event("close"));
    },
  });
}

function mountAppDom(): void {
  document.documentElement.innerHTML = html;
  mountSimplePickerDialogs();
}

function resetAppState(): void {
  refreshSourcesList([]);
  appState.selectedSourceIds = new Set();
  appState.rawRows = [];
  appState.searchTruncated = false;
  appState.rows = [];
  appState.columns = [];
  appState.searchSeq = 0;
  appState.lastAppliedSeq = -1;
  appState.selectedCell = null;
  appState.parentLabelOverrides = new Map();
}

describe("application DOM interaction smoke", () => {
  beforeEach(() => {
    invokeMock.mockReset();
    installDialogPolyfill();
    mountAppDom();
    resetAppState();
  });

  it("opens, submits, and cancels shared confirmation dialogs", async () => {
    const urlResult = promptUrlInput("接続 URL");
    const urlDialog = document.getElementById("url-auto-input-dialog") as HTMLDialogElement;
    const urlInput = document.getElementById("url-auto-input-dialog-input") as HTMLInputElement;

    expect(urlDialog.open).toBe(true);
    expect(document.getElementById("url-auto-input-dialog-hint")?.textContent).toBe("接続 URL");
    urlInput.value = "  https://example.test/data  ";
    (document.getElementById("url-auto-input-dialog-ok") as HTMLButtonElement).click();

    await expect(urlResult).resolves.toBe("https://example.test/data");
    expect(urlDialog.open).toBe(false);

    const deleteResult = confirmDelete("削除しますか");
    expect(document.getElementById("confirm-dialog-message")?.textContent).toBe("削除しますか");
    (document.getElementById("confirm-dialog-cancel") as HTMLButtonElement).click();
    await expect(deleteResult).resolves.toBe(false);
  });

  it("opens the source connection chooser and dispatches the selected kind", () => {
    const openAddDialog = vi.fn();
    const openParentSettingsDialog = vi.fn(async () => {});

    mountConnectionChooser({ openAddDialog, openParentSettingsDialog });
    (document.getElementById("add") as HTMLButtonElement).click();

    const chooser = document.getElementById("connection-chooser") as HTMLDialogElement;
    expect(chooser.open).toBe(true);
    const notion = [...chooser.querySelectorAll<HTMLButtonElement>(".connection-kind-item")]
      .find((button) => button.textContent === "Notion データベース");
    expect(notion).toBeDefined();
    notion!.click();

    expect(chooser.open).toBe(false);
    expect(openAddDialog).toHaveBeenCalledWith({
      type: "notion",
      title: "接続先を追加",
      connectionAdd: true,
    });
  });

  it("filters the connection chooser incrementally and clears the query", () => {
    mountConnectionChooser({ openAddDialog: vi.fn(), openParentSettingsDialog: vi.fn(async () => {}) });
    (document.getElementById("add") as HTMLButtonElement).click();

    const filter = document.getElementById("connection-chooser-filter") as HTMLInputElement;
    filter.value = "ブックマーク";
    filter.dispatchEvent(new Event("input"));
    expect([...document.querySelectorAll<HTMLElement>(".connection-kind-item")].map((item) => item.textContent))
      .toEqual(["ブラウザ: ブックマーク"]);
    expect([...document.querySelectorAll<HTMLElement>(".connection-kind-group")].map((item) => item.textContent))
      .toEqual(["ローカルファイル・PC"]);

    (document.getElementById("connection-chooser-filter-clear") as HTMLButtonElement).click();
    expect(filter.value).toBe("");
    expect(document.querySelectorAll(".connection-kind-item").length).toBe(CONNECTION_KIND_OPTIONS.length);
    expect([...document.querySelectorAll<HTMLElement>(".connection-kind-group")].slice(0, 2)
      .map((item) => item.textContent)).toEqual(["Entra ID", "Microsoft 365"]);
  });

  it("offers CSV and both OneDrive types as direct choices", () => {
    const openAddDialog = vi.fn();
    const openParentSettingsDialog = vi.fn(async () => {});

    mountConnectionChooser({ openAddDialog, openParentSettingsDialog });
    const chooser = document.getElementById("connection-chooser") as HTMLDialogElement;
    const choices = [...chooser.querySelectorAll<HTMLButtonElement>(".connection-kind-item")];

    expect(choices.some((button) => button.textContent === "CSV ファイル")).toBe(true);
    expect(choices.some((button) => button.textContent === "OneDrive（組織）")).toBe(true);
    expect(choices.some((button) => button.textContent === "OneDrive（個人）")).toBe(true);

    choices.find((button) => button.textContent === "CSV ファイル")!.click();
    expect(openAddDialog).toHaveBeenLastCalledWith({
      type: "csv",
      title: "テーブル追加",
      connectionAdd: false,
    });

    choices.find((button) => button.textContent === "OneDrive（個人）")!.click();
    expect(openAddDialog).toHaveBeenLastCalledWith({
      type: "microsoft_account_onedrive",
      title: "テーブル追加",
      connectionAdd: false,
    });
  });

  it("opens the OneDrive form even when a Microsoft 365 connection already exists", () => {
    appState.sources = [{
      id: 1,
      type_: "graph_entra_users",
      name: "ユーザー",
      parent: "Microsoft 365",
      refresh_interval: 60,
      status: null,
      last_success_at: null,
      last_error: null,
      record_count: 0,
    }];
    const openAddDialog = vi.fn();
    const openParentSettingsDialog = vi.fn(async () => {});

    mountConnectionChooser({ openAddDialog, openParentSettingsDialog });
    const oneDrive = [...document.querySelectorAll<HTMLButtonElement>(".connection-kind-item")]
      .find((button) => button.textContent === "OneDrive（組織）");
    oneDrive!.click();

    expect(openParentSettingsDialog).not.toHaveBeenCalled();
    expect(openAddDialog).toHaveBeenCalledWith({
      type: "graph_onedrive",
      title: "接続先を追加",
      connectionAdd: true,
    });
  });

  it("runs a search from mounted DOM and renders its response state", async () => {
    appState.selectedSourceIds = new Set([7]);
    invokeMock.mockResolvedValue(undefined);
    invokeMock.mockResolvedValueOnce({
      seq: 1,
      rows: [{
        source_id: 7,
        source_name: "顧客",
        label: "田中",
        open_ref: null,
        fields: { 氏名: "田中" },
      }],
      truncated: false,
    } as never);

    const onAfterSearch = vi.fn();
    const controller = mountSearchControllerFromDom({
      onAfterSearch,
      renderSources: vi.fn(),
    });
    (document.getElementById("search") as HTMLInputElement).value = "田中";

    await controller.runSearch();

    expect(invokeMock).toHaveBeenCalledWith("search", {
      query: "田中",
      sourceIds: [7],
      seq: 1,
      limit: 10000,
    });
    expect(appState.rows).toHaveLength(1);
    expect(document.getElementById("result-info")?.textContent).toBe("1 件");
    expect(onAfterSearch).toHaveBeenCalledOnce();
  });

  it("全解除と該当なしを区別し、お気に入りでは現在存在する表だけを数える", async () => {
    const controller = mountSearchControllerFromDom({ onAfterSearch: vi.fn(), renderSources: vi.fn() });
    const info = document.getElementById("result-info")!;
    appState.sources = [1, 2, 3].map(id => ({
      id, name: `表${id}`, type_: "csv", parent: "", record_count: 1, refresh_interval: 60,
      status: "ok", last_success_at: null, last_error: null,
    }));
    invokeMock.mockResolvedValue(undefined);
    invokeMock.mockResolvedValueOnce({ seq: 1, rows: [], truncated: false } as never);
    await controller.runSearch();
    expect(info.textContent).toBe("検索対象なし");
    appState.selectedSourceIds = new Set([1, 2, 3]);
    invokeMock.mockResolvedValueOnce({ seq: 2, rows: [], truncated: false } as never);
    const pending = controller.runSearch();
    appState.selectedSourceIds.clear();
    await pending;
    expect(info.textContent).toBe("0 件（3テーブルを検索）");
    const preset = { id: 1, name: "一覧", query: "文房具", source_ids: [2, 99], created_at: "" };
    invokeMock.mockResolvedValueOnce({ seq: 3, rows: [], truncated: false } as never);
    controller.applyPreset(preset);
    await vi.waitFor(() => expect(info.textContent).toBe("0 件（1テーブルを検索）"));
    expect(preset.source_ids).toEqual([2, 99]);
    expect(invokeMock).toHaveBeenCalledWith("add_search_history_entry", { query: "文房具" });
  });

  it("検索の省略理由と表示分のみの出力を示し、全件取得後に解除する", async () => {
    appState.selectedSourceIds = new Set([7]);
    const controller = mountSearchControllerFromDom({ onAfterSearch: vi.fn(), renderSources: vi.fn() });
    const rows = [{ source_id: 7, source_name: "商品", label: null, open_ref: null, fields: {} }];
    const dialog = mountExportDialog({
      isTruncated: () => appState.searchTruncated,
      getRows: () => appState.rows, getColumns: () => appState.columns,
      setResultInfo: vi.fn(),
    });
    for (const [seq, global_limit_hit, capped_sources, reason] of [
      [1, false, ["商品"], "テーブル別の表示上限（商品）"],
      [2, true, [], "全体の表示上限"],
      [3, true, ["商品"], "全体の表示上限\nテーブル別の表示上限（商品）"],
      [4, false, [], ""],
    ] as const) {
      invokeMock.mockResolvedValueOnce({ seq, rows, truncated: !!reason, global_limit_hit, capped_sources } as never);
      await controller.runSearch();
      const info = document.getElementById("result-info")!;
      expect(info.textContent).toBe(reason ? "1 件表示・続きあり" : "1 件");
      expect(info.querySelector("span")?.title ?? "").toBe(reason);
      dialog.openExportDialog();
      expect(document.getElementById("export-count")!.textContent!.includes("表示分のみ")).toBe(!!reason);
      document.getElementById("export-cancel")!.click();
    }
  });

  it("出力画面を開いた後に結果が替わっても確認済みの列と行を保存する", async () => {
    appState.columns = ["テーブル"];
    appState.rows = [{ source_id: 7, source_name: "商品", label: null, open_ref: null, fields: {} }];
    mountExportDialog({
      isTruncated: () => true, getRows: () => appState.rows, getColumns: () => appState.columns,
      setResultInfo: vi.fn(),
    }).openExportDialog();
    appState.columns = ["見出し"];
    appState.rows = [];
    vi.mocked(save).mockResolvedValueOnce("test.tsv");
    const button = document.getElementById("export-ok")!;
    vi.mocked(writeFile).mockClear();
    button.click();
    await vi.waitFor(() => expect(writeFile).toHaveBeenCalledOnce());
    expect(new TextDecoder().decode(vi.mocked(writeFile).mock.calls[0][1] as Uint8Array))
      .toBe("テーブル\r\n商品");
  });

  it("失敗した表だけに警告と再読込を表示し、コピー値と検索履歴を変えない", () => {
    const source = {
      id: 7, name: "商品", type_: "csv", parent: "", record_count: 1, refresh_interval: 60,
      status: "ok", last_success_at: "2026-01-01 12:00", last_error: null,
    };
    const other = { ...source, id: 8 };
    appState.columns = ["テーブル"];
    appState.rows = [7, 8].map(source_id => ({
      source_id, source_name: "商品", label: null, open_ref: null, fields: {},
    }));
    const div = (id: string) => document.getElementById(id) as HTMLDivElement;
    const reloadOne = vi.fn(async () => {});
    const menus = mountContextMenus({
      sourceMenu: div("ctx-menu"), gridMenu: div("grid-ctx-menu"), parentMenu: div("parent-ctx-menu"),
    }, {
      reloadOne, parentLabel: vi.fn(), reloadSummaryMessage: vi.fn(), cellText: vi.fn(),
      getCellUrl: vi.fn(), openEditDialog: vi.fn(), openParentSettingsDialog: vi.fn(),
      openExportDialog: vi.fn(), loadSources: vi.fn(), renderSources: vi.fn(), runSearch: vi.fn(),
      setResultInfo: vi.fn(), copySelected: vi.fn(), copyRowAsTsv: vi.fn(),
      copyRowAsTsvWithHeader: vi.fn(), copyRowAsJson: vi.fn(),
    }, () => null);
    const grid = mountGridView({
      viewportEl: div("grid-viewport"), spacerEl: div("grid-spacer"), rowsEl: div("grid-rows"),
      headEl: div("grid-head"), gridRoot: div("grid"),
    }, { ...menus, totalGridWidth: () => 400, onRowsRendered: vi.fn() });
    const retry = document.querySelector<HTMLButtonElement>('[data-action="retry-source"]')!;
    const cells = () => document.querySelectorAll<HTMLElement>("#grid-rows .cell");
    refreshSourcesList([{ ...source, status: "error" }, other]);
    grid.renderRows();
    expect(cells()[0].title).toContain("2026-01-01 12:00");
    expect(cells()[0].querySelector('[role="img"]')?.getAttribute("aria-label")).toContain("失敗");
    expect(cells()[1].textContent).toBe("商品");
    expect(grid.cellText(appState.rows[0], 0)).toBe("商品");
    cells()[1].dispatchEvent(new MouseEvent("contextmenu", { bubbles: true }));
    expect(retry.hidden).toBe(true);
    cells()[0].dispatchEvent(new MouseEvent("contextmenu", { bubbles: true }));
    expect(retry.hidden).toBe(false);
    retry.click();
    expect(reloadOne).toHaveBeenCalledExactlyOnceWith(7);
    refreshSourcesList([source, other]);
    grid.renderRows();
    expect(cells()[0].title).toBe("");
    expect(cells()[0].textContent).toBe("商品");
    cells()[0].dispatchEvent(new MouseEvent("contextmenu", { bubbles: true }));
    expect(retry.hidden).toBe(true);
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it("renders grid rows and moves the selected cell by keyboard", () => {
    appState.columns = ["#", "氏名"];
    appState.rows = [{
      source_id: 7,
      source_name: "顧客",
      label: "田中",
      open_ref: null,
      fields: { 氏名: "田中" },
    }];

    const controller = mountGridView({
      viewportEl: document.getElementById("grid-viewport") as HTMLDivElement,
      spacerEl: document.getElementById("grid-spacer") as HTMLDivElement,
      rowsEl: document.getElementById("grid-rows") as HTMLDivElement,
      headEl: document.getElementById("grid-head") as HTMLDivElement,
      gridRoot: document.getElementById("grid") as HTMLDivElement,
    }, {
      closeAllContextMenus: vi.fn(),
      openGridContextMenu: vi.fn(),
      totalGridWidth: () => 400,
      onRowsRendered: vi.fn(),
    });

    controller.renderRows();
    const cells = document.querySelectorAll<HTMLDivElement>("#grid-rows .cell");
    expect([...cells].map((cell) => cell.textContent)).toEqual(["1", "田中"]);

    cells[0].dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    expect(appState.selectedCell).toEqual({ row: 0, col: 0 });

    document.getElementById("grid")!.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }),
    );
    expect(appState.selectedCell).toEqual({ row: 0, col: 1 });
    expect(document.querySelector("#grid-rows .cell.sel")?.textContent).toBe("田中");
  });
});
