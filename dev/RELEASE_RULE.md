# EveryDB 配布手順

0.1.1からWindows 11 x64向けに他の対応ツールと同じInno共通形式で配布する。0.1.3以降は開発者自己署名（CN=KotorinChunChun）とRFC 3161時刻印を付ける。旧0.1.0のMSI／NSISとassetは変更しない。

## 候補の確認とビルド

Node.js/npm、Rust stable、Visual Studio C++ビルドツール、WebView2 Runtimeを用意する。PowerShellはpwshを使う。

1. package.json、package-lock.json、Cargo.toml、Cargo.lock、tauri.conf.jsonの内部SemVerを一致させる。tool.jsonには下記の対応する製品版を記録する。ビルド時にも不一致を拒否する。
2. `npm ci`、`npm run check:all`、`pwsh -File dev/scripts/test-script-naming.ps1`を実行する。
3. [テスト方法](../docs/development/testing.md)に従って依存監査と手動受入を確認し、未実施範囲を版別impへ残す。
4. `pwsh -File dev/scripts/build-release-EveryDB-kotorintoys.ps1`でバンドルなしのReleaseを生成する。開発用秘密ファイルは読み込まない。

## 共通インストーラー

親KotorinToysが固定gitlinkから展開したソースに対し、`dev/scripts/publish-packages.ps1 -Products EveryDB`、`dev/scripts/build-installers.ps1`を実行する。前者がEveryDB.exe、サンプル、tool.json、文書、利用条件、[第三者表示](../licenses/README.md)、共通maintenanceとその.NET表示を収集し、後者が内容を照合する。任意のローカル作業中バイナリを差し込まない。

配布形式は `EveryDB-<版>-setup.exe`、`EveryDB-packages.json`、`EveryDB-SHA256SUMS.txt`。本体0.1.5以降が固定リポジトリ・製品識別・版・サイズ・SHA-256を照合する。旧MSI／NSISの登録を自動削除しない。利用者データ `%APPDATA%\com.everydb.app` は導入先へ同梱せず、アンインストールでも保持する。

## 公開

ユーザーの明示指示があるときだけ、親のpublish-releases工程または同等の照合を通して[EveryDB Releases](https://github.com/KotorinChunChun/EveryDB/releases)へ公開する。候補の固定コミット・タグ、実際の署名状態、ファイル名・サイズ・SHA-256、監査の残存事項・未検証範囲を版別報告と日本語ノートへ記録する。未受入の範囲があればPre-releaseとする。LICENSE.mdとTHIRD_PARTY_NOTICES.txtも添付する。

公開後は匿名HTTPで全assetのサイズ・SHA-256を再照合する。既存assetやタグを上書きせず、履歴整理前のEveryDB-private-archiveはPrivate・archivedを維持する。秘密値と署名用秘密鍵はC:\AI\env\EveryDBへ置き、ソースやログへ出力しない。
## 署名付き共通Inno

親の固定公開ソースと、EveryDBの確定コミットを別々に展開し、release-source.jsonに両方を記録する。共有本体のgitlinkや製品定義を変更する必要はない。親のpublish-packages.ps1でEveryDBだけを収集した後、子のdev/scripts/build-release-EveryDB-installer.ps1へPayload・ParentSource・Outputを渡す。秘密鍵は既存のWindows証明書ストアを利用し、エクスポートしない。

本体・保守EXE・setupの署名は、固定thumbprint・Valid・時刻印を要求する。アンインストーラーはInnoの署名成功ログと、導入後の実ファイルで確認する。署名後にpayloadのファイル台帳を更新し、再検査する。

共通台帳のsignatureは、既存ローダーとの互換性上unsigned-public-build／unsigned-local-buildという従来の識別子を維持する。この値を暗号署名の検査結果として使わない。実際の署名は追加のsigning情報とEveryDB-signatures.json、実ファイルのAuthenticodeで示す。公開ノートでは開発者自己署名であることを明記する。一般のPCへ証明書の信頼を自動登録しない。

## 訂正リリース

[KotorinToys共通の訂正公開規約](https://github.com/KotorinChunChun/KotorinToys/blob/main/docs/development/corrected-releases.md)に従う。軽微な修正は元のvX.Y.Zブランチを維持し、mainにも反映する。3成分の初回訂正はvX.Y.Z.1、既存4成分は公開済みの第4成分を1増やす。一度公開した番号は再利用しない。公開前のやり直しは同じ番号を使う。機能追加・互換性変更は通常の次版とする。

Cargo/Tauri/npmはSemVerを使うため、訂正の内部版はX.Y.Z+N、製品版はX.Y.Z.Nとする。例: 内部0.1.3+1、tool.json・タイトル・管理IPC・setup名・Inno AppVersion・配布台帳・タグは0.1.3.1。Windowsの数値FileVersion/ProductVersionも0.1.3.1で、Windows文字列リソースとTauri内部のpackage情報は0.1.3+1となる。第4成分は1～65535、各基本成分は0～65535で先頭0の別表記を認めない。初回3成分は今までの表記を維持する。

訂正版では上記の各manifestとlock内の自製品版を揃える。製品ID KotorinToys.EveryDB、Tauri identifier com.everydb.app、既存の署名証明書、DB保存先を維持する。署名前に実EXEの数値版とtool.jsonを照合する。版が4成分であることを理由に旧MSI/NSISへ切り替えない。

実公開の明示依頼を受けたときだけ、旧Release本文・タグ・通常版/開発版の区分を控え、旧Releaseを先に取り下げる。旧タグを保持し、親config/withdrawn-releases.jsonと公開索引へ反映して候補から消えたことを確認する。通常版/開発版と配布形式を引き継ぎ、訂正後の仕様・版・配布物に整えた本文を使う。標準publish-releases.ps1では-CorrectionNotesを渡し、署名付きの専用経路でも同じ取り下げ順・照合を行う。Windows用本文にはEdge向け手順リンクを残す。

初めて4成分の非MSIX版を配る前に、本体の4成分対応を3成分の本体リリースで利用者へ届ける。親のローカル対応コミットだけをもって配信済みと扱わない。配布候補では初回導入・旧版上書き・版検出・データ保持・実署名・匿名再取得と索引を確認する。今回の規約対応試験は実際の署名・インストール・公開を許可するものではない。
