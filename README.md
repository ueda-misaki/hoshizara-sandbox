# hoshizara-sandbox

ほしざらサンドボックス：粉・水・火が流れ落ちる、ずっと触れる物理シミュレーションおもちゃ。

## 遊び方

ブラウザーで `index.html` を開き、下のパレットから素材を選んでキャンバスをなぞります。右クリックまたは Alt＋クリックで素材を拾えます。直線モードでは始点から終点まで、指やマウスを離したときに描きます。一時停止中も描画できます。「おまかせ地形」で丘、池、木、溶岩池のある風景を作り直せます。PNG保存はキャンバスの画像をダウンロードします。ビルドや外部ライブラリは不要です。

## 性能設計

約3pxを1セルとし、種類・寿命・色の個体差・更新済みフラグを個別の `Uint8Array` に保持します。各ステップは下から走査し、行ごとに左右の走査方向をランダム化します。オフスクリーンのキャンバスに `ImageData` を一括転送し、画面へ拡大描画します。

`requestAnimationFrame` で通常は毎フレーム3ステップ更新します。42 FPS未満が約3秒続くと2ステップに減らし、55 FPS以上が約8秒続くと3ステップへ戻します。タブが非表示の間は描画と更新を止めます。

## Cloudでの検証

- `python3 -m http.server 3000` とヘッドレス Chromium 156 で起動し、コンソールエラー0件。マウスとタッチエミュレーションでの描画、直線、スポイト、PNG生成を確認しました。
- Node.jsで固定乱数を使い、セルを配置して1〜35ステップ進める反応テスト8件が通過しました。消火と蒸気、溶岩の石化、砂と星砂の沈下、油の浮上、煙と蒸気の上昇・消散、着火と発煙、氷の融解、種の開花を確認しました。
- おまかせ地形の描画中に、1280×900とスマホ相当の390×844のビューポートでどちらも約60 FPSを計測しました。

## 酸・花火玉・風・プリセット

- 酸は黄緑色の液体です。砂・星砂・木・氷を煙に変えるたびに弱まり、最後は水になります。水に触れた場合も水に変わります。
- 花火玉は火や溶岩で点火できます。置いたままでも導火時間が過ぎると爆発し、色とりどりの火花が広がったあと、落ちながら消えます。
- 風ボタンを押すと無風、右風、左風の順に切り替わります。煙・蒸気・火・火花・種が風に流されます。
- 「火山」「水槽」「花畑」はキャンバスを消去してシーンを配置します。花畑では、再生中に水シャワーが地面の種を育てます。

### 追加の反応テスト

リポジトリのルートで次のコマンドを実行すると、固定乱数で3種類の反応を再現できます。

```sh
node <<'JS'
const assert = require('node:assert/strict');
const { Sandbox, EMPTY, ACID, SAND, SMOKE, FIREWORK, FIRE, LAVA, SPARK } = require('./app.js');

const acid = new Sandbox(21, 21, () => 0.5);
const center = 10 * acid.width + 10;
acid.set(center, ACID);
acid.set(center - acid.width, SAND);
acid.step();
assert.equal(acid.cells[center - acid.width], SMOKE);
assert.equal(acid.life[center], 2);
console.log('酸が砂を溶かして薄まり、煙を発生させる');

for (const heat of [FIRE, LAVA, EMPTY]) {
  const fireworks = new Sandbox(21, 21, () => 0.5);
  fireworks.set(center, FIREWORK, heat === EMPTY ? 1 : undefined);
  fireworks.set(center - fireworks.width, heat);
  fireworks.step();
  assert.ok(!fireworks.cells.includes(FIREWORK));
  assert.ok(fireworks.cells.filter(type => type === SPARK).length >= 8);
  for (let step = 0; step < 40; step++) fireworks.step();
  assert.ok(!fireworks.cells.includes(SPARK));
}
console.log('花火玉が火・溶岩・寿命で爆発し、火花が消える');

for (const wind of [-1, 0, 1]) {
  const air = new Sandbox(21, 21, () => 0.5);
  air.wind = wind;
  air.set(center, SMOKE);
  air.step();
  assert.equal(air.cells[center - air.width + wind], SMOKE);
}
console.log('煙が無風では真上に、風があるときは風向きに沿って移動する');
JS
```

### 改善ラウンドの計測結果

- Node.js v24.22.3 で上の反応テストがすべて通過しました。酸の砂・星砂・木・氷・水・壁・溶岩との接触、プリセット3種の初期配置、花畑の開花も確認しました。
- ローカル HTTP とヘッドレス Chromium 156 で、1280×900 とスマホ相当の390×844を検証しました。どちらもマウスまたはタッチで花火玉と酸を描け、火花の描画と風向き3段階の切替を確認しました。
- 両サイズとも、火山・水槽・花畑の描画中に FPS 表示をシーンごとに2回計測し、すべて60 FPSでした。コンソールエラーおよび未処理のページ例外は0件でした。
