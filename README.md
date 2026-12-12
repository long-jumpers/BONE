# 動画姿勢推定アプリ（PoseStudio: YOLO11 + ByteTrack + RTMPose / ViTPose++）

動画から人物を検出・追跡し、主要人物 1 名の 17 関節キーポイント（COCO 形式）を推定して、**確認用動画 3 本（全体骨格動画・crop 動画 2 本）・CSV データ・AI 学習対応 NPZ データ・要約テキスト・構造化メタデータ JSON の計 7 ファイル**を用途別フォルダ階層で出力するデスクトップアプリケーションです。

姿勢推定エンジンは高速・省メモリな **RTMPose（RTMLib / ONNX Runtime）** と、研究・教師データ作成向け高精度な **ViTPose++（ONNX Runtime / PyTorch / Hugging Face Transformers）** を切り替えられます。
デスクトップ UI は **PyWebView + React/Vite** で構成されており、複数動画の予約登録・連続自動解析・画面遷移/再起動時の入力保持・ドラッグ＆ドロップに加えて、**ローカル PC 実行と Google Colab GPU ハイブリッド実行（`SSH直結` / `手動URL`）の切り替え** に対応しています。

---

## 目次

- [1. 動作環境と対応構成](#1-動作環境と対応構成)
- [2. 新規パソコンでの事前準備（ダウンロード・リンク一覧）](#2-新規パソコンでの事前準備ダウンロードリンク一覧)
  - [2.1 必須ソフトウェア](#21-必須ソフトウェア)
  - [2.2 OS・実行環境別の追加ソフトウェア](#22-os実行環境別の追加ソフトウェア)
  - [2.3 Google Colab ハイブリッド実行を使う場合（任意・高速GPU推論）](#23-google-colab-ハイブリッド実行を使う場合任意高速gpu推論)
  - [2.4 開発者向けツール（UIを編集・再ビルドする場合のみ）](#24-開発者向けツールuiを編集再ビルドする場合のみ)
- [3. 初期構築からアプリ起動までの手順](#3-初期構築からアプリ起動までの手順)
  - [3.1 リポジトリの取得](#31-リポジトリの取得)
  - [3.2 Windows（NVIDIA GPU版・推奨・高速）](#32-windowsnvidia-gpu版推奨高速)
  - [3.3 Windows（CPU版）](#33-windowscpu版)
  - [3.4 macOS（CPU版）](#34-macoscpu版)
  - [3.5 GPU環境とCPU環境についての補足・切り替え](#35-gpu環境とcpu環境についての補足切り替え)
- [4. Google Colab GPU ハイブリッド実行の使い方](#4-google-colab-gpu-ハイブリッド実行の使い方)
  - [4.1 ハイブリッド処理の仕組み（推論中断とローカル書き出しの分離）](#41-ハイブリッド処理の仕組み推論中断とローカル書き出しの分離)
  - [4.2 方法①：SSH直結（自動・推奨）モード（Windows）](#42-方法ssh直結自動推奨モードwindows)
  - [4.3 方法②：手動URL（従来ノートブック）モード](#43-方法手動url従来ノートブックモード)
  - [4.4 自動停止・複数PCでの持ち替え・キャッシュの挙動](#44-自動停止複数pcでの持ち替えキャッシュの挙動)
- [5. アプリの使い方（GUI操作ガイド）](#5-アプリの使い方gui操作ガイド)
  - [5.1 画面構成](#51-画面構成)
  - [5.2 基本の流れ（予約〜連続解析）](#52-基本の流れ予約連続解析)
  - [5.3 画面遷移・再起動時の状態保持、中断・失敗・重複回避の仕様](#53-画面遷移再起動時の状態保持中断失敗重複回避の仕様)
  - [5.4 実行ログ・進捗表示・デバイスの挙動](#54-実行ログ進捗表示デバイスの挙動)
- [6. 設定項目の説明](#6-設定項目の説明)
- [7. 出力ファイル仕様（v2.0）・AI学習データ活用・2段階処理の仕組み](#7-出力ファイル仕様v20ai学習データ活用2段階処理の仕組み)
  - [7.1 出力フォルダ階層とファイル一覧](#71-出力フォルダ階層とファイル一覧)
  - [7.2 CSV フォーマット（人間・表計算向け）](#72-csv-フォーマット人間表計算向け)
  - [7.3 NPZ フォーマット（Python・AI学習向け）](#73-npz-フォーマットpythonai学習向け)
  - [7.4 metadata.json / summary.txt の構造](#74-metadatajson--summarytxt-の構造)
  - [7.5 骨格推定 AI・動作解析 AI の学習データとしての活用ガイド](#75-骨格推定-ai動作解析-ai-の学習データとしての活用ガイド)
  - [7.6 2段階処理アーキテクチャ](#76-2段階処理アーキテクチャ)
- [8. 開発者向け情報（コマンドオプション・UI開発・自動テスト）](#8-開発者向け情報コマンドオプションui開発自動テスト)
- [9. トラブルシューティング](#9-トラブルシューティング)

---

## 1. 動作環境と対応構成

| OS / 環境 | 対応実行モード | 使用する依存定義 | 起動方法 |
| --- | --- | --- | --- |
| **Windows 10 / 11** | **NVIDIA GPU (CUDA 13.0)** / **Colab GPU** | `requirements-gpu.txt` + `rtmlib` (`--no-deps`) | `rtmlib起動.vbs`（ウィンドウなし） / `rtmlib起動.cmd` / `.\.venv\Scripts\python.exe gui.py` |
| **Windows 10 / 11** | **CPU** / **Colab GPU** | `requirements.txt` | `rtmlib起動.vbs` / `rtmlib起動.cmd` / `.\.venv\Scripts\python.exe gui.py` |
| **macOS** (Apple Silicon / Intel) | **CPU** / **Colab GPU (手動URL)** | `requirements.txt` | `rtmlib起動.command` または `python gui.py` |

> **macOS および非GPU PC での実行について**
> - ローカル推論の `DEVICE` 設定は `auto` / `cpu` / `cuda` に対応しており、NVIDIA CUDA 非対応環境では `auto`（初期値）で自動的に CPU 実行になります。
> - ローカルに高速な GPU がない環境でも、後述の **Google Colab GPU ハイブリッド実行** を使えばクラウド上の GPU（T4 / L4 / A100 等）で高速推論できます。

---

## 2. 新規パソコンでの事前準備（ダウンロード・リンク一覧）

新しいパソコンで初めて環境を作る場合は、以下のソフトウェアを先に用意してください。

### 2.1 必須ソフトウェア

| 項目 | ダウンロード先・導入方法 | 備考 |
| --- | --- | --- |
| **Python（3.11〜3.14）** | [Python 公式ダウンロード](https://www.python.org/downloads/) | GPU版の `onnxruntime-gpu` が **Python 3.11以上**、PyTorch / torchvision の構成が `!=3.14.1` を要求します（**3.14.10 で動作確認済み**）。<br>**Windows注意点**: インストーラー最初の画面下部 **「Add python.exe to PATH」に必ずチェック** を入れてください。 |
| **本リポジトリのソースコード** | [GitHub リポジトリページ](https://github.com/Shiro-to215/rtmlib-pose-estimation) | Git で `clone` するか、緑色の「`<> Code`」→「`Download ZIP`」で取得します（次章参照）。 |
| **Git**（`git clone` を使う場合） | [Git 公式ダウンロード](https://git-scm.com/downloads) | ZIP ダウンロードで済ませる場合は不要です（macOS は Command Line Tools に含まれます）。 |

> **初回解析時の自動ダウンロード（インターネット接続）**
> YOLO11 の重みファイル（`yolo11*.pt`）、RTMPose のモデル（ONNX zip）、および ViTPose++ のモデル（Hugging Face Hub の `usyd-community/vitpose-plus-*`）は Git には含まれていません。**各モデルの初回解析実行時に自動的にダウンロード** されるため、初回実行時はインターネットに接続した状態で行ってください。
> ViTPose++ は初回ロード時に ONNX 形式へ変換してローカルキャッシュ（`VITPOSE_ONNX_CACHE_DIR`）に保存し、2 回目以降はオフライン優先読み込みするため高速に起動します。

### 2.2 OS・実行環境別の追加ソフトウェア

| 対象 | 項目 | ダウンロード先・備考 |
| --- | --- | --- |
| **Windows (NVIDIA GPU版)** | **NVIDIA グラフィックスドライバー** | [NVIDIA ドライバーダウンロード](https://www.nvidia.com/ja-jp/drivers/)<br>CUDA 13.0 に対応する最新の公式ドライバーを導入してください。PyTorch に CUDA / cuDNN が同梱されており ONNX Runtime からも読み込むため、**CUDA Toolkit の別途インストールは不要**です。 |
| **Windows 10 等** | **Microsoft Edge WebView2 ランタイム** | [Edge WebView2 公式ページ](https://developer.microsoft.com/ja-jp/microsoft-edge/webview2/)<br>Windows 11 は標準搭載のため通常不要です。Windows 10 でアプリウィンドウが開かない場合のみ導入してください。 |
| **macOS** | **Xcode Command Line Tools**（必要時のみ） | ターミナルで `xcode-select --install` |

### 2.3 Google Colab ハイブリッド実行を使う場合（任意・高速GPU推論）

- **手動URL（従来ノートブック）モード** を使う場合：Google アカウント（ブラウザ）のみで利用できます。
- **SSH直結（自動・推奨）モード（Windows）** を使う場合：以下を使用します（初回はアプリ内の「Colab 接続設定」モーダルからガイド・自動実行できます）。
  - **`uv`**（`google-colab-cli` の導入用。未導入時は [uv 公式手順](https://docs.astral.sh/uv/getting-started/installation/) で導入後、GUI 上のボタンから `google-colab-cli` を導入可能）
  - **Windows OpenSSH クライアント**（Windows 10/11 は標準搭載。SSH 鍵 `~/.ssh/id_ed25519` はアプリ内ボタンで自動生成可能）
  - **Google アカウント**（Colab 無料枠または Colab Pro / Compute Units）

### 2.4 開発者向けツール（UIを編集・再ビルドする場合のみ）

通常利用者はビルド済みフロントエンド（`frontend/dist/`）がリポジトリに含まれているため **Node.js の導入は不要** です。React/TypeScript 画面をカスタマイズする場合のみ導入してください。

- **Node.js（LTS推奨）**: [Node.js 公式ダウンロード](https://nodejs.org/)

---

## 3. 初期構築からアプリ起動までの手順

### 3.1 リポジトリの取得

#### 方法1：Git で取得する場合（推奨）

```bash
git clone https://github.com/Shiro-to215/rtmlib-pose-estimation.git
cd rtmlib-pose-estimation
```

#### 方法2：ZIP でダウンロードする場合

1. [GitHub リポジトリページ](https://github.com/Shiro-to215/rtmlib-pose-estimation) を開き、**「`<> Code`」→「`Download ZIP`」** をクリックします。
2. ダウンロードした ZIP ファイルを展開し、展開されたフォルダ（`gui.py` が入っているフォルダ）をターミナル／PowerShell で開きます。

---

### 3.2 Windows（NVIDIA GPU版・推奨・高速）

プロジェクトのフォルダで **PowerShell** を開き、以下を上から順番に実行します。

```powershell
# 1. 仮想環境 (.venv) を作成
python -m venv .venv

# 2. pip を最新化
.\.venv\Scripts\python.exe -m pip install --upgrade pip

# 3. GPU版に必要なパッケージを一括インストール（CUDA 13.0版 PyTorch + ONNX Runtime GPU + UI）
.\.venv\Scripts\python.exe -m pip install -r requirements-gpu.txt

# 4. rtmlib を CPU版 onnxruntime の自動導入をスキップしてインストール
.\.venv\Scripts\python.exe -m pip install --no-deps rtmlib==0.0.16
```

**アプリを起動する：**

- ターミナルを表示せずに起動する場合：**`rtmlib起動.vbs` をダブルクリック**（デスクトップへショートカットを作成することもできます。プロジェクトフォルダを移動した場合はショートカットを作り直してください）
- ターミナル付きで起動する場合：**`rtmlib起動.cmd` をダブルクリック**、または PowerShell で `.\.venv\Scripts\python.exe gui.py` を実行

---

### 3.3 Windows（CPU版）

NVIDIA 製 GPU を搭載していない Windows PC（または Colab 実行専用の PC）の場合は、PowerShell で以下を実行します。

```powershell
# 1. 仮想環境 (.venv) を作成
python -m venv .venv

# 2. pip を最新化
.\.venv\Scripts\python.exe -m pip install --upgrade pip

# 3. CPU版の依存パッケージを一括インストール
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

**アプリを起動する：**
- `rtmlib起動.vbs` または `rtmlib起動.cmd` をダブルクリック、または PowerShell から `.\.venv\Scripts\python.exe gui.py`

---

### 3.4 macOS（CPU版）

```bash
# 1. 仮想環境 (.venv) を作成
python3 -m venv .venv

# 2. 仮想環境を有効化
source .venv/bin/activate

# 3. pip を最新化
python -m pip install --upgrade pip

# 4. 依存パッケージを一括インストール
python -m pip install -r requirements.txt
```

**アプリを起動する：**
- コマンドから起動：`./.venv/bin/python gui.py`
- ダブルクリックで起動（初回のみ `chmod +x rtmlib起動.command` を実行してから Finder で開く）

---

### 3.5 GPU環境とCPU環境についての補足・切り替え

#### GPU版（`requirements-gpu.txt`）の技術構成と `--no-deps` の理由
- GPU 用の構成は **PyTorch 2.14.1 / torchvision 0.29.1（CUDA 13.0版）**・**ONNX Runtime GPU 1.31.1**・**Transformers 4.49.0 以上（ViTPose++ 用）** です。実行時に PyTorch 同梱の CUDA / cuDNN DLL を `onnxruntime-gpu` にも読み込ませるため（[pose_estimators/base.py](pose_estimators/base.py)）、CUDA Toolkit の別途導入は不要です。
- `rtmlib==0.0.16` は依存関係に CPU 版 `onnxruntime` を指定しており、同時に導入すると `onnxruntime-gpu` を上書きして GPU 推論が壊れます。そのため `requirements-gpu.txt` を先に入れ、`rtmlib==0.0.16` のみ `--no-deps` で導入します。

#### 既存の CPU 環境から GPU 環境へ切り替える場合（Windows）

```powershell
.\.venv\Scripts\python.exe -m pip uninstall -y onnxruntime
.\.venv\Scripts\python.exe -m pip install --force-reinstall -r requirements-gpu.txt
.\.venv\Scripts\python.exe -m pip install --no-deps rtmlib==0.0.16
```

#### GPU環境を維持したままパッケージを追加・更新する場合

```powershell
.\.venv\Scripts\python.exe -m pip install "pywebview>=6.0" "transformers>=4.49.0" "onnx>=1.16"
```

---

## 4. Google Colab GPU ハイブリッド実行の使い方

### 4.1 ハイブリッド処理の仕組み（推論中断とローカル書き出しの分離）

上部ヘッダーの実行先スイッチを **`Colab`** に切り替えると、以下のようにローカル PC と Google Colab の GPU で負荷を分担します。

1. **Colab GPU 側（`colab_server`）**:
   - 動画をチャンクアップロード（同一動画の SHA-256 がキャッシュ済みならスキップし、次の予約動画を最大 5 本まで裏で先読みアップロード）。
   - 常駐ワーカー（`gui.py --persistent-worker`）上で Pass 1（YOLO + ByteTrack）と Pass 2（RTMPose / ViTPose++）を `data_only` モードで実行し、`data/`（CSV・NPZ）とメタデータのみを階層付き ZIP で返却します。
2. **ローカル PC 側（独立バックグラウンド書き出し）**:
   - ZIP を展開してメタデータをローカルの実動画情報へ正規化した後、**独立したバックグラウンドスレッドで 3 本の MP4 動画（`videos/` 配下）を書き出し**ます。その間に Colab GPU 側は次の動画の推論を進めます。
   - **書き出し中の表示と中断保護**:
     - ローカル書き出し中の動画は予約リスト（キュー）には混ぜず、ダッシュボード進捗ストリップ直下の専用バー（`MP4 動画をローカル書き出し中`）に独立表示します。
     - **「解析中断」を押しても Colab の推論キューだけが即座に停止し、すでに骨格推定が終わった動画の ZIP 取得〜ローカル MP4 書き出しは途中で切られず裏で完走して完了（`done`）になります。**
     - ローカル書き出し中にアプリ自体を閉じようとした場合は確認ダイアログで保護します。

### 4.2 方法①：SSH直結（自動・推奨）モード（Windows）

ブラウザ操作や URL コピペなしで、アプリ内の操作だけで Colab GPU ランタイム割り当て・サーバー起動・SSH ポート転送まで自動完結するモードです（デフォルト設定）。

#### 初回セットアップ（PC ごとに 1 回のみ）
上部バーの **Colab 接続設定ボタン** を開くと **「PC セットアップ状況」** カードが表示されます。すべてモーダル内から準備できます。
1. **Colab CLI (`google-colab-cli`)**: `uv` 導入済みなら **「`uv` で自動インストール」** で導入可能。
2. **SSH 鍵 (`ed25519`)**: **「SSH 鍵を自動生成」** で `~/.ssh/id_ed25519` を作成。
3. **Google 認証**: **「Google 認証を開始」** → 表示された URL をブラウザで許可 → 認証コードを貼り付けて **「認証コード送信」**（完了後は残高 Compute Units も表示）。

#### ランタイム設定と実行
- **使用 GPU アクセラレータ**: `T4` / `L4`（High-RAM固定）/ `A100` / `G4` / `H100`
- **High-RAM (`--high-mem`)**: 必要に応じて有効化（`L4` 選択時は自動無効）
- **Google Drive モデルキャッシュ同期**: 既定 OFF（ON 時に Drive 障害が出ても警告のみで `/content/.cache` へ自動フォールバック）
- **無操作時の自動停止（分）**: 既定 30 分（`0` で無効）
- 準備後はメイン画面の **`▶ 解析開始`** を押すだけで自動起動・接続して解析が始まります。

### 4.3 方法②：手動URL（従来ノートブック）モード

複数台の PC から 1 つの Colab サーバーへ接続したい場合や macOS 等で利用する場合は、モーダル内の **`手動URL（従来ノートブック）`** タブに切り替えます。

1. Google Colab で [colab/launch_colab_server.ipynb](colab/launch_colab_server.ipynb) を開き、GPU ランタイム（`T4` / `L4` / `A100` 等）を選択。
2. セル 1〜4 を順に実行し、セル 4 の **サーバー URL** と **API トークン** をアプリ側の `手動URL` タブへ貼り付け → **「接続テスト」** → **「保存して反映」**。
3. 上部バーの **`▶ 解析開始`** でジョブを送信します。

### 4.4 自動停止・複数PCでの持ち替え・キャッシュの挙動

- **無操作自動停止（ローカル側）**: 解析が停止した状態が設定時間（既定 30 分）続くと自動で `colab stop` を実行してランタイムを解放します。Colab 推論終了後はローカル MP4 書き出し中でもランタイムを即停止可能です。
- **アプリ終了時の自動停止**: ウィンドウを閉じると SSH トンネルと実行中セッションを自動停止します。
- **リモート側ウォッチドッグ**: スリープ・クラッシュ等で通信途絶が 30 分続くと Colab サーバー側も自己停止します。
- **複数 PC 切り替え**: PC ごとに初回セットアップを 1 回行えば同一 Google アカウントで切り替え運用できます（他 PC の残存セッションは `[?]` として警告表示）。

---

## 5. アプリの使い方（GUI操作ガイド）

### 5.1 画面構成

上部ヘッダーのピルナビゲーションで **「ダッシュボード」「予約を追加」「基本設定」**（および予約ごとの「個別設定」）を切り替えて操作します。

1. **上部ヘッダー**
   - **ナビゲーションピル**: `ダッシュボード` / `予約を追加`（書きかけ動画がある場合は件数バッジ表示） / `基本設定`（未保存の変更がある場合はドット表示）
   - **実行先スイッチ**: `ローカル` / `Colab` 切替 ＋ Colab 接続設定・状態表示（稼働中はクイック停止ボタン表示）
   - **メインアクション**: `▶ 解析開始` / `■ 解析中断`
2. **ダッシュボード画面**
   - **左ペイン**:
     - **ステータス・進捗ストリップ**: 待機/完了/失敗件数、解析中は YOLO / 骨格推定の 2 段階進捗、待機時は選択中予約のスペックまたは **既定の推論構成（`RTMPose` / `ViTPose++` クイック切替スイッチ付き）** を表示
     - **ローカル動画書き出しバー（書き出し中のみ表示）**: Colab 推論完了後のローカル MP4 書き出し状況を表示
     - **予約リスト**: 検索バー・状態フィルタ（すべて/待機/失敗）・複数選択（`Ctrl` / `Shift`）・上下移動・ドラッグ＆ドロップ並び替え・個別設定（歯車アイコン）・下部ドロップ枠
   - **右ペイン**: 16:9 ライブプレビュー ＆ 実行ログ（クリアボタン付き）
3. **予約を追加画面**
   - 動画選択（複数選択・ドラッグ＆ドロップ対応）、出力先フォルダー指定、**出力 7 ファイル（`videos/`・`data/` 階層）のプレビュー**、適用される初期設定サマリー（`基本設定を確認` ボタン付き）
4. **基本設定 / 個別設定画面**
   - 出力先設定カード ＋ 3 つのサブタブ（`基本・出力設定` / `トラッキング・重み設定` / `可視化・オーバーレイ設定`）
   - 「予約を追加」から基本設定を開いた場合は左上に `← 予約を追加` 戻るボタンが表示され、保存後も自動で「予約を追加」画面へ戻ります。

### 5.2 基本の流れ（予約〜連続解析）

1. **基本設定を確認・保存する（初回推奨）**: 上部ナビの `基本設定`（またはダッシュボード右上の `RTMPose / ViTPose++` スイッチ）で既定の出力親フォルダー・モデル・デバイスを設定します（`gui_settings.json` に保存）。
2. **動画を予約に追加する**: `予約を追加` タブまたはダッシュボード下部枠へ動画をドロップします。
   - **1 本選択時**: 出力先フォルダーを直接指定でき、生成される 7 ファイルのパスがプレビューされます。
   - **複数本選択時**: 出力親フォルダーを指定すると配下に動画ごとのサブフォルダーが自動作成されます。
   - **`予約リストに追加する`** を押すと予約が登録され、最後に使った出力親フォルダーが次回の既定出力先として自動記憶されます。
3. **順番・個別設定を調整する**: 予約リストの並び替えや歯車アイコンからの個別設定（モデル・出力先変更等）を行います。
4. **解析を開始する**: 上部バーの **`▶ 解析開始`** を押すと先頭から順に連続解析を実行します（解析中も新規予約の追加や未実行予約の編集が可能です）。

### 5.3 画面遷移・再起動時の状態保持、中断・失敗・重複回避の仕様

- **画面遷移・再起動時の入力保持**:
  - 「予約を追加」で選択中の動画や出力先設定は、他画面（「基本設定を確認」や「ダッシュボード」等）へ移動しても保持され、**アプリを終了・再起動しても復元**されます（`.reservation_draft.json` に保存）。登録完了時および明示的な「キャンセル」押下時のみクリアされます。
  - ダッシュボードへ動画をドロップした際、すでに書きかけの予約動画がある場合は上書きせず追記されます。
  - 「基本設定」「個別設定」の未保存の編集内容・出力先・開いていたサブタブ、およびダッシュボードの検索語・フィルタ・選択状態も画面遷移で保持されます（不要時は設定画面ヘッダーの「変更を破棄」で元に戻せます）。
- **完了・失敗・中断**:
  - 正常完了した予約は予約リストから自動で非表示になり（出力ファイルは保持）、失敗した予約は赤いカードで残って個別設定の見直しや再試行ができます。
  - **`■ 解析中断`** は実行中の推論を停止し、その動画を待機リストの先頭へ戻します（Colab で推論完了済みのローカル MP4 書き出しは裏でそのまま完走します）。
- **フォルダ重複の自動回避**: 同名の出力先フォルダーが既に存在する場合は `_2`, `_3` のように連番を自動付与して既存結果を保護します。
- **永続化ファイル（いずれも `.gitignore` 対象）**:
  - `gui_settings.json`（基本設定・既定出力親フォルダー）
  - `analysis_queue.json`（予約一覧・状態・個別設定）
  - `.reservation_draft.json`（書きかけの予約追加ドラフト）
  - `.colab_config.json`（Colab 接続設定）
  - `.analysis_jobs/`（実行設定スナップショット・ログ）

### 5.4 実行ログ・進捗表示・デバイスの挙動

- **`DEVICE`**: `auto`（CUDA 利用可能時は GPU、不足時は自動で CPU へフォールバック）/ `cuda`（GPU 強制）/ `cpu`（CPU 強制）。
- **進捗表示**: 0〜50% が Pass 1（YOLO 検出・追跡）、50〜100% が Pass 2（姿勢推定）。完了時に各段階の処理時間（秒）と処理速度（フレーム/秒）をログ出力します。

---

## 6. 設定項目の説明

### タブ1：基本・出力設定

| 設定キー | UI表示名 | 初期値 | 説明 |
| --- | --- | --- | --- |
| `POSE_ENGINE` | 姿勢推定エンジン | `rtmpose` | `RTMPose`（高速・省メモリ / ONNX）または `ViTPose++`（研究・教師データ向け最高精度 / ONNX & PyTorch）。非選択側の設定も保持されます。 |
| `DEVICE` | 推論実行デバイス | `auto` | `auto` / `cpu` / `cuda` |
| `CAPTURE_FPS` | 元動画の撮影フレームレート (FPS) | 空欄 (`None`) | スローモーション動画の実撮影 FPS（例: `240`, `119.88`）。空欄時はメタデータ（`exiftool` / `ffprobe`）→ コンテナ再生 FPS の順に自動取得。 |

**YOLO 検出・しきい値設定**

| 設定キー | UI表示名 | 初期値 | 説明 |
| --- | --- | --- | --- |
| `YOLO_MODEL` | YOLOモデル | `yolo11m.pt` | `n`（最速）〜 `x`（最高精度） |
| `YOLO_BATCH_SIZE` | YOLO バッチサイズ | `1` | `1`〜`512`（CPU 時は `1` 固定、VRAM 制限・OOM 時は自動縮小） |
| `YOLO_IMAGE_SIZE` | YOLO 入力解像度 | `1280` | `320`〜`2560` px（32 刻み） |
| `YOLO_CONFIDENCE` | YOLO 検出信頼度 | `0.20` | 人物検出の最低スコア（`0.01`〜`1.0`） |
| `YOLO_IOU` | YOLO NMS IoU しきい値 | `0.50` | 重複ボックス除外しきい値 |
| `YOLO_CLASSES` | 検出対象クラスID | `[0]` | COCO クラス ID（`0` = `person`） |

**RTMPose 骨格推定設定（`POSE_ENGINE = rtmpose` 時）**

| 設定キー | UI表示名 | 初期値 | 説明 |
| --- | --- | --- | --- |
| `RTMLIB_POSE_MODEL` | RTMPose モデル | `x` | `t` / `s` / `m` / `l` / `x` |
| `RTMLIB_POSE_INPUT_SIZE` | 入力解像度 | `384x288` | `256x192` または `384x288`（`t/s/m` は `256x192` のみ、`l` は両方対応、`x` は `384x288` のみ。非対応時は設定カード直上に警告表示） |
| `BACKEND` | 推論バックエンド | `onnxruntime` | `onnxruntime`（推奨）/ `opencv` |
| `RTMPOSE_BATCH_SIZE` | RTMPose バッチサイズ | `1` | `1`〜`512`（非対応 ONNX・CPU・VRAM 不足時は自動調整） |
| `KEYPOINT_THRESHOLD` | 関節スコアしきい値 | `0.45` | 骨格描画・品質フラグ判定のしきい値 |

**ViTPose++ 骨格推定設定（`POSE_ENGINE = vitpose` 時）**

| 設定キー | UI表示名 | 初期値 | 説明 |
| --- | --- | --- | --- |
| `VITPOSE_MODEL` | ViTPose++ モデルサイズ | `h` | `s` / `b` / `l` / `h`（`usyd-community/vitpose-plus-*`） |
| `VITPOSE_INPUT_SIZE` | 解像度 | `256x192` | `256x192`（Classic デコーダ・UDP 後処理固定） |
| `VITPOSE_PRECISION` | 計算精度 (CUDA) | `fp16` | `fp16`（半精度・高速）/ `fp32`（単精度）。座標復号は常に FP32 実行 |
| `VITPOSE_FLIP_TEST` | Flip Test（左右反転 TTA） | `true` (`ON`) | 反転ヒートマップ平均化で精度向上。ON 時は反転一致度（`flip_consistency_px`）も自動記録 |
| `VITPOSE_BATCH_SIZE` | ViTPose++ バッチサイズ | `4` | `1`〜`512`（ローカル 16〜32、Colab L4/A100/H100 等では 64〜512 も指定可。空き VRAM に応じて自動調整） |
| `KEYPOINT_THRESHOLD` | 関節スコアしきい値 | `0.45` | RTMPose 側と共通キー |

### タブ2：トラッキング・重み設定

| グループ | 設定キー（初期値） | 説明 |
| --- | --- | --- |
| トラッカー・主要被写体選択 | `YOLO_TRACKER` (`bytetrack.yaml`), `TARGET_BOX_FILL_MAX_FRAMES` (`60`), `TARGET_SELECTION_MIN_FRAMES` (`15`), `TARGET_SELECTION_COVERAGE_WEIGHT` (`0.5`) | 追跡アルゴリズム、消失時の線形補間上限フレーム数、主要被写体の自動選定基準 |
| トラック安定化・予測重み | `TRACK_MAX_MISSED_FRAMES` (`8`), `TRACK_MATCH_THRESHOLD` (`2.0`), `TRACK_VELOCITY_SMOOTHING` (`0.35`), `TRACK_RAW_ID_BONUS` (`2.0`), `TRACK_PREDICTED_BOX_WEIGHT` (`0.35`), `TRACK_PREDICTION_MAX_FRAMES` (`2`) | トラック消失許容、マッチコスト、速度平滑化、生 ID 一致ボーナス、予測ボックス重み・先読み上限 |

### タブ3：可視化・オーバーレイ設定

| 設定キー | UI表示名 | 初期値 | 説明 |
| --- | --- | --- | --- |
| `SKELETON_LINE_WIDTH` | 骨格ライン線幅 | `2` px | ボーン線の太さ（`1`〜`8` px、crop 側は比例スケーリング） |
| `KEYPOINT_RADIUS` | 関節点サークル半径 | `4` px | 関節点円の半径（`1`〜`12` px） |
| `LABEL_FONT_SCALE` | ラベル文字倍率 | `1.0` | 全体動画左上の `Frame: N` 文字倍率（`0.3`〜`2.0`） |

---

## 7. 出力ファイル仕様（v2.0）・AI学習データ活用・2段階処理の仕組み

### 7.1 出力フォルダ階層とファイル一覧

出力ファイル名は **出力先フォルダーの最下層フォルダ名**（例: `跳躍動画`）をプレフィックスとして、用途別サブフォルダに自動整理されます（`schema_version: "2.0"`）。

```text
<出力親フォルダー>/跳躍動画/
├── 跳躍動画_summary.txt             # 人間向けの要約レポート（動画情報・AI構成・品質サマリー）
├── 跳躍動画_metadata.json           # 構造化メタデータ＆マニフェスト（全設定・SHA-256・タグ・品質統計）
├── videos/
│   ├── 跳躍動画_skeleton.mp4        # 全体動画（主要人物の骨格＋左上に Frame: N 表示、ID非表示）
│   ├── 跳躍動画_crop_raw.mp4        # 人物クロップ動画（骨格なし・モデル入力解像度）
│   └── 跳躍動画_crop_skeleton.mp4   # 人物クロップ動画（骨格あり・文字オーバーレイなし）
└── data/
    ├── 跳躍動画_keypoints.csv       # Excel・簡易解析向けの関節座標表（53列 / UTF-8 BOM）
    └── 跳躍動画_pose.npz            # Python・AI学習向けの完全数値配列データ（allow_pickle=False）
```

### 7.2 CSV フォーマット（人間・表計算向け）

- **エンコーディング**: UTF-8 BOM 付き（Excel でそのまま文字化けせず開けます）
- **列構成（計 53 列）**: `frame`, `time_seconds` に続き、COCO 17 関節ごとの `{部位}_x`, `{部位}_y`, `{部位}_score` を記録します（`person_0_` プレフィックスやトラッキング ID 列はありません）。
  - 17 部位（順）: `nose`, `left_eye`, `right_eye`, `left_ear`, `right_ear`, `left_shoulder`, `right_shoulder`, `left_elbow`, `right_elbow`, `left_wrist`, `right_wrist`, `left_hip`, `right_hip`, `left_knee`, `right_knee`, `left_ankle`, `right_ankle`
- `time_seconds` は `CAPTURE_FPS` 基準の経過秒数です。人物未検出・推定失敗フレームは座標列が空欄になります。
- しきい値未満の関節も生の座標・スコアが出力されるため、後から表計算やスクリプト上で任意にしきい値フィルタできます。

### 7.3 NPZ フォーマット（Python・AI学習向け）

`np.load("data/<name>_pose.npz", allow_pickle=False)` で安全・高速に読み込める圧縮 NumPy アーカイブです。

| キー名 | Shape / dtype | 説明 |
| --- | --- | --- |
| `schema_version` | `()` unicode | `"2.0"` |
| `coordinate_convention` | `()` unicode | `"udp_pixel_center_0_to_wh_minus_1"`（座標系規約） |
| `frame_indices` | `(T,) int32` | 0-based フレーム番号 |
| `timestamps_sec` | `(T,) float64` | 等間隔時刻 `idx / capture_fps` |
| `pts_sec` | `(T,) float64` | コンテナ実 PTS 時刻（秒、VFR 解析用。取得不可フレームは `NaN`） |
| `keypoints_xy` | `(T, 17, 2) float32` | 元画像ピクセル座標（欠損 `NaN`） |
| `keypoints_score` | `(T, 17) float32` | 各関節の信頼度スコア（欠損 `NaN`） |
| `crop_keypoints_xy` | `(T, 17, 2) float32` | crop 内座標 `[0, crop_w-1] x [0, crop_h-1]`（UDP 基準、欠損 `NaN`） |
| `target_boxes` | `(T, 4) float32` | 主要人物 bbox `[x1, y1, x2, y2]`（欠損 `NaN`） |
| `target_box_score` | `(T,) float32` | YOLO の主要人物検出信頼度（補間・欠損時は `NaN`） |
| `box_state` | `(T,) int8` | `0=未検出`, `1=YOLO実測`, `2=線形補間` |
| `crop_centers` / `crop_scales` / `crop_size` | `(T,2)` / `(T,2)` / `(2,)` | UDP アフィン変換パラメータ（元動画から無劣化 crop 画像を完全再現可能） |
| `all_person_boxes` | `(M, 4) float32` | 全フレームの全人物検出 bbox（CSR 圧縮形式） |
| `all_person_scores` | `(M,) float32` | 全人物検出の YOLO 信頼度（CSR 圧縮形式） |
| `all_person_frame_offsets` | `(T+1,) int32` | フレーム `t` の全検出スライス範囲 `[offsets[t] : offsets[t+1]]` |
| `target_det_index` | `(T,) int32` | フレーム `t` の全検出中で主要人物に対応するローカル添字（補間/未検出は `-1`） |
| `other_person_count` | `(T,) int16` | フレーム `t` に写っている主要人物以外の検出人数 |
| `crop_overlap_other_iou` | `(T,) float32` | crop 領域に対する他人物ボックスの最大重なり率（`0.0〜1.0`） |
| `flip_consistency_px` | `(T, 17) float32` | ViTPose++ Flip Test 時の左右反転予測ズレ量（crop px。RTMPose / Flip OFF 時は `NaN`） |
| `keypoint_jump_px` | `(T, 17) float32` | 前フレームからの関節移動距離（元画像 px。先頭/欠損は `NaN`） |
| `frame_quality_flags` | `(T,) uint16` | フレーム品質ビットフラグ（`0` = すべての検査をパスしたクリーンフレーム） |

**`frame_quality_flags` のビット定義**:
- `bit 0` (`1`): `no_pose`（骨格欠損）
- `bit 1` (`2`): `box_interpolated`（線形補間ボックス）
- `bit 2` (`4`): `low_keypoint_score`（低信頼関節が多い）
- `bit 3` (`8`): `high_flip_inconsistency`（Flip Test 予測ズレが大きい）
- `bit 4` (`16`): `keypoint_jump`（前フレームからの急激な関節飛び）
- `bit 5` (`32`): `other_person_overlap`（crop 枠内への他人物写り込み）

### 7.4 `metadata.json` / `summary.txt` の構造

- **`<name>_metadata.json`**（`schema_version: "2.0"`）:
  - `video`: 元動画パス・動画名・**`source_sha256`**・解像度・実フレーム数・撮影/再生 FPS・VFR 検知・実時間
  - `tags`: データセット分割用タグ（`subject_id`, `camera_id`, `session_id`, `source_parent_folder`, `notes`）
  - `ai`: YOLO・姿勢推定エンジン（モデル/解像度/精度/Flip Test/バックエンド/骨格トポロジー `skeleton_edges`・`flip_pairs`）・全トラッキング設定・描画設定
  - `execution`: 解析日時（`created_at`）・実行環境（`local` / `colab`）・デバイス・各段階の処理時間
  - `quality_flag_definitions` / `quality_summary`: クリーンフレーム数・比率、補間フレーム数、他人物重複フレーム数、平均スコア、平均 Flip ズレ量
  - `outputs`: 全 7 ファイルへの相対パス一覧
- **`<name>_summary.txt`**: 上記の主要項目を人間がメモ帳等でそのまま読める形式でまとめたテキストファイル。

### 7.5 骨格推定 AI・動作解析 AI の学習データとしての活用ガイド

本アプリは「全フレームの無欠損データ（`pose.npz`）＋再現性完全な索引（`metadata.json`）」を出力する責務に徹しています。外部の学習パイプライン／データセット変換スクリプトと組み合わせることで、以下の両用途へ高品質に展開できます。

1. **2D 骨格推定モデルの学習・知識蒸留（例: ViTPose++-H → RTMPose 蒸留 / 競技特化ファインチューニング）**
   - **無劣化画像の抽出**: 確認用の `videos/<name>_crop_raw.mp4` は `mp4v` 不可逆圧縮のため、学習用静止画は **元動画 ＋ `pose.npz` の `(crop_centers, crop_scales, crop_size)`** から直接 `cv2.warpAffine` して PNG 切り出しすることを推奨します。
   - **高品質擬似ラベルの選別**: `frame_quality_flags == 0`、`target_box_score`、`flip_consistency_px`、`crop_overlap_other_iou` を使ってノイズ・他人物被りフレームを自動除外できます（逆に `flags != 0` は人手アノテーション修正の優先候補になります）。
   - **ワンステージモデル（YOLO-Pose 等）向け**: `all_person_boxes` を使って他人物の存在を把握できるため、未ラベル人物を背景として誤学習するリスクを回避できます。
   - **データリーク防止＆間引き**: `metadata.json` の `video.source_sha256` や `tags` 単位で Train / Val を分割し、高 FPS 動画は動き量（`keypoint_jump_px`）や等間隔でサンプリングしてください。
2. **骨格時系列モデル・動作解析 AI（ST-GCN / Transformer / フォーム評価）**
   - 全フレームが欠けずに保存されており、VFR 動画でも `pts_sec` と `timestamps_sec` の両方を参照できます。`box_state` や `keypoints_score` を信頼度マスクとして入力・損失重み付けに利用できます。

### 7.6 2段階処理アーキテクチャ

1. **第1段階（Pass 1: 全体追跡）**: 動画全体を YOLO11 + ByteTrack/BoT-SORT で一括追跡し、安定した主要人物 1 名を自動選定して欠損フレームを線形補間します。同時に各フレームの `pts_sec`・全人物検出・YOLO 信頼度を収集し、完了時に YOLO と CUDA キャッシュを解放します。
2. **第2段階（Pass 2: 直接骨格推定）**: 確定した矩形をもとに UDP アフィン変換して RTMPose または ViTPose++ で骨格推定を行い（ViTPose++ の Flip Test 有効時は反転一致度も同時算出）、ローカル実行時は MP4 3 本＋データ一式を保存、Colab 実行時は数値データのみ生成してローカル側で MP4 3 本を並列書き出しします。

---

## 8. 開発者向け情報（コマンドオプション・UI開発・自動テスト）

### コマンドラインオプション（`gui.py`）

```bash
python gui.py           # 標準起動（PyWebView + ビルド済み frontend/dist を使用）
python gui.py --dev     # Vite 開発サーバー (http://localhost:5173) に接続して起動
python gui.py --debug   # PyWebView デバッグモードを有効にして起動
```

※ 内部サブプロセス用に `--analysis-worker` および `--persistent-worker` も用意されています。

### フロントエンド（React/Vite）の編集・再ビルド

```bash
cd frontend
npm install
npm run dev    # 開発サーバー（別ターミナルで python gui.py --dev）
npm run build  # 本番用ビルド（frontend/dist/ を更新）
```

※ `frontend/dist/` は Git 管理対象のため、UI ソース変更時は `npm run build` の結果もあわせてコミットしてください。

### 自動テストの実行方法

> `tests/` ディレクトリは `.gitignore` 対象です。ローカルにテストスイートを配置している開発環境では以下で実行できます。

```powershell
# 全 Python テストの一括実行
.\.venv\Scripts\python.exe -m unittest discover -s tests

# Colab ハイブリッド & CLI/SSH ランチャーテスト
.\.venv\Scripts\python.exe -m unittest discover -s tests -p "test_colab*.py" -v
```

---

## 9. トラブルシューティング

- **「フロントエンドのビルドが必要です (`frontend/dist/index.html` が検出されませんでした)」と表示される**
  - Node.js 導入後に `cd frontend && npm install && npm run build` を実行してください。
- **Windows で起動しても画面が開かない・WebView 関連エラーが出る**
  - Windows 10 等では [Microsoft Edge WebView2 ランタイム](https://developer.microsoft.com/ja-jp/microsoft-edge/webview2/) を導入してください。
- **NVIDIA GPU 搭載 PC なのに `実行デバイス: CPU` と表示される**
  - CPU 版 `onnxruntime` が混入している可能性があります。[3.5 GPU環境とCPU環境についての補足・切り替え](#35-gpu環境とcpu環境についての補足切り替え) の再導入手順を実行し、NVIDIA ドライバーが CUDA 13.0 対応かご確認ください。
- **Colab（SSH直結）で上位 GPU（`A100` / `L4` / `G4` / `H100`）の割り当てが失敗する**
  - 契約プラン・Compute Units・空き枠・他 PC の残存セッション（`[?]`）が原因です。モーダル内の **「`T4` に切り替えて再試行」** を試すか、ブラウザ上の Google Colab「ランタイム → セッションを管理」から不要セッションを解放してください。
- **Colab の Google Drive マウントが失敗する**
  - `SSH直結` モードでは既定 OFF であり、ON 時の障害も自動で `/content/.cache` へフォールバックします。`手動URL` モード時はセル 1 の `USE_DRIVE_CACHE` のチェックを外してください。
- **macOS で `rtmlib起動.command` をダブルクリックしても開けない**
  - `chmod +x rtmlib起動.command` 実行後、Finder 上で **右クリック（Control＋クリック）→「開く」** を試してください。
- **ViTPose++ 初回実行時にモデル読み込みが進まない／エラーになる**
  - 初回のみ Hugging Face Hub への接続と ONNX エクスポートが必要です。不足パッケージがある場合は `python -m pip install "transformers>=4.49.0" "onnx>=1.16"` を実行してください。
