# 港の光と表面素材

[Poly Haven](https://polyhaven.com/) の [CC0 素材](https://polyhaven.com/license) を使用しています。各作品を撮影・加工した方々に感謝します。ゲームに必要な画像はすべて [public/assets/harbour/](public/assets/harbour/) に同梱しています。プレイ中に素材サイトへはアクセスしません。

| 使用箇所 | 元の作品 | 作者 | ゲーム用のファイル |
| --- | --- | --- | --- |
| ソーダピアの港と昼の光 | [Witsand Private Harbor](https://polyhaven.com/a/witsand_private_harbor) | Jenelle van Heerden（撮影）、Jarod Guest（処理） | `harbour.webp` |
| 夕凪マリーナの夕焼け | [The Sky Is On Fire](https://polyhaven.com/a/the_sky_is_on_fire) | Greg Zaal（HDRI） | `evening.webp` |
| 星降るラグーンの夜景 | [Shanghai Bund](https://polyhaven.com/a/shanghai_bund) | Greg Zaal | `bund.webp` |
| 対戦コートの舗装 | [Concrete Floor Worn 02](https://polyhaven.com/a/concrete_floor_worn_02) | Dimitrios Savva | `apron.webp`、`apron-surface.webp` |
| ロビーの桟橋 | [Wood Planks Grey](https://polyhaven.com/a/wood_planks_grey) | Rob Tuytel | `timber.webp`、`timber-surface.webp` |
| コンクリートの汚れ | [Dirty Concrete](https://polyhaven.com/a/dirty_concrete) | Rob Tuytel | `salt.webp` の赤チャンネル |
| 金属表面の使用感 | [Blue Metal Plate](https://polyhaven.com/a/blue_metal_plate) | Rob Tuytel | `salt.webp` の緑・青チャンネル |

モチと着せ替え小物の編集用データは [models/](models/) にあります。船、岸壁、クレーン、コート、ジャンプ台、機材ケース、表彰台などはゲーム内で立体形状を組み立てています。

## 音楽と効果音

対戦曲 [Breakwater](public/assets/breakwater.mp3) はこのゲーム用に OpenAI Sound で生成したインスト曲です。91秒のステレオ音源を MP3 に変換し、90秒の対戦に合わせて再生しています。発射、着地、ボム、ヒットなどの効果音は [Web Audio](public/src/effects.js) でゲーム中に合成しています。

## 素材を再生成する場合

プレイには再生成の作業は不要です。加工方法を変えたい場合は、表の各ページから次の元ファイルをダウンロードし、同じフォルダーの直下に置きます。ファイル名には作品ページの URL の末尾と同じ ID を使用します。

- 背景3点は 8K の Radiance HDR です。ファイル名は `<ID>_8k.hdr` です。
- 舗装は 2K、桟橋は 1K の JPG です。両方とも `diff`、`nor_gl`、`rough` の3枚を使います。例として `concrete_floor_worn_02_nor_gl_2k.jpg` が必要です。
- 汚れと金属は `dirty_concrete_diff_1k.jpg`、`blue_metal_plate_diff_1k.jpg`、`blue_metal_plate_rough_1k.jpg` を使います。

Node.js 22.12 以降で、元ファイルを置いたフォルダーへのパスを指定します。以下では `source-images` を例にしています。

```sh
npm install --no-save --package-lock=false sharp@0.35.5 three@0.180.0
node tools/pack-coast.mjs ./source-images
```

[変換スクリプト](tools/pack-coast.mjs) はパノラマを対数符号化し、水平線から上へ22.5度の範囲は元の画素を残します。上空と足元の行数を減らし、配信用には横8192 × 縦1024の WebP に収めます。タッチ端末やテクスチャサイズに制限のある端末には、横4096 × 縦512の `-mobile.webp` を配信します。[読み込み処理](public/src/radiance.js) が角度と光量を復元し、画面に見える背景と物体の反射に使います。

舗装と桟橋では、色と表面の情報を別々に保存します。`-surface` の赤・緑チャンネルは法線の向き、青チャンネルは粗さです。`salt.webp` は各シェーダーで参照する汚れと摩耗のマスクです。
