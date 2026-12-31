// 代表の問い合わせで、上から5件に入ってほしい部品。結果は design/SEARCH_QUALITY.md に残す
export const QUALITY = [
  ["おしゃれ", "command-palette", "affectui-side-folder"],
  ["オシャレなUI", "segmented", "magicui-dock"],
  ["洗練された", "range-chart", "affectui-side-folder"],
  ["かっこいい", "command-palette", "magicui-shiny-button"],
  ["モダンなデザイン", "segmented", "magicui-shiny-button"],
  ["高級感のあるボタン", "button", "magicui-shimmer-button"],
  ["ガラス", null, "affectui-tooltip"],
  ["すりガラス", null, "magicui-progressive-blur"],
  ["ミニマル", "andon-screen", "magicui-grid-pattern"],
  ["動きのあるUI", "segmented", "magicui-globe"],
  ["弾むボタン", "button", "magicui-shiny-button"],
  ["カーソルに追従", null, "magicui-pointer"],
  ["立体的な演出", null, "affectui-cover-flow"],
  ["グラデーションの文字", null, "magicui-aurora-text"],
  ["光る枠線", null, "magicui-border-beam"],
  ["透過する背景", null, "magicui-ripple"],
  ["紙吹雪", null, "magicui-confetti"],
  ["マーキー", null, "magicui-marquee"],
  ["border beam", null, "magicui-border-beam"],
  ["工場掲示", "andon-screen", null],
  ["プレゼン向けのゆったりした部品", "page-section", "magicui-text-reveal"],
  ["担当者を並べ替えたい", "sortable-list", null],
]

// ここから下は、合否にしない測定用の問い。結果は design/SEARCH_QUALITY.md に残す。期待する id があることは、テストで固定する。
// 1回目の別の問い。結果を見る前に決めた。独立レビューで実在しない id が5件見つかり、
// simple-table→basic-table、text-field→input、form-field→field に直し、affectui-table と affectui-typing-indicator は外した
export const HELD = [
  ["地球儀", ["magicui-globe"]],
  ["流れるロゴの帯", ["magicui-marquee", "affectui-logo-marquee"]],
  ["背景に粒を散らしたい", ["magicui-particles"]],
  ["数字がカウントアップする", ["magicui-number-ticker", "affectui-number-ticker", "rolling-number"]],
  ["スマホの画面枠に入れて見せる", ["magicui-iphone", "magicui-android"]],
  ["タイピング風の文字", ["magicui-typing-animation"]],
  ["ふわっと現れる", ["magicui-blur-fade", "affectui-text-reveal", "magicui-text-animate"]],
  ["リキッドグラス", ["magicui-dock", "affectui-frost-cloud", "affectui-tooltip", "magicui-progressive-blur"]],
  ["ネオンのような枠", ["magicui-neon-gradient-card", "magicui-shine-border", "magicui-border-beam"]],
  ["ダークモード切替のアニメーション", ["magicui-animated-theme-toggler"]],
  ["マウスに反応するカード", ["magicui-magic-card"]],
  ["カードがくるくる回る演出", ["affectui-cover-flow", "affectui-model-wheel"]],
  ["AIの回答を待つ表示", ["affectui-shimmer-loader"]],
  ["お客様の声を並べる", ["affectui-testimonial-wall"]],
  ["円形の進捗", ["magicui-animated-circular-progress-bar"]],
  ["コードを見せる", ["affectui-code-block", "magicui-code-comparison", "magicui-terminal"]],
  ["落ち着いた上品な一覧", ["data-table", "basic-table"]],
  ["シンプルな入力欄", ["input", "affectui-text-field", "field"]],
]

// 2回目の別の問い。独立レビューの修正後、結果を見る前に決めた
export const FRESH = [
  ["すっきりした検索欄", ["search-input"]],
  ["きれいな稼働率", ["operating-rate"]],
  ["モダンな異常履歴", ["anomaly-history"]],
  ["シンプルな担当者の並び替え", ["sortable-list"]],
  ["かっこいいKPI", ["kpi-card"]],
  ["上品な日付の入力", ["date-field", "calendar", "affectui-date-picker"]],
  ["洗練されたタブ", ["tabs"]],
  ["ゆったりした現場のボタン", ["andon-button"]],
  ["滑らかな通知", ["toast", "magicui-animated-list", "affectui-notification-stack"]],
  ["コンパクトな表", ["data-table", "basic-table", "ag-grid"]],
  ["高級感のあるカード", ["magicui-magic-card", "magicui-neon-gradient-card", "affectui-card"]],
  ["背景にグラデーション", ["magicui-warp-background", "affectui-grid-background", "magicui-retro-grid", "magicui-light-rays"]],
  ["光が走るボタン", ["magicui-shimmer-button", "magicui-shiny-button"]],
  ["吹き出しの会話", ["affectui-ghosted-chat", "affectui-comment-thread"]],
  ["地図に拠点を出す", ["magicui-dotted-map", "magicui-globe"]],
  ["虫眼鏡で拡大する", ["magicui-lens", "image-zoom"]],
  ["星の評価", ["affectui-rating"]],
  ["ファイルの階層", ["magicui-file-tree", "affectui-tree-view", "tree"]],
  ["Affect UI のボタン", ["affectui-button"]],
  ["おしゃれなダイアログ", ["dialog", "affectui-dialog"]],
]

// 見た目の言葉を足しても、言葉だけで探した上位5件が、結果か補欠候補に残ることを確かめる組み合わせ
export const NOUNS = ["並べ替え", "表", "一覧", "グラフ", "フォーム", "入力フォーム", "ボタン", "カード", "時系列", "異常履歴", "稼働率", "ダイアログ", "通知", "日付", "カレンダー", "検索", "絞り込み", "ファイル", "担当者", "生産数", "アンドン", "メニュー", "タブ", "入力欄", "Excel", "概要", "図面", "工程"]
export const LOOKS = ["シンプルな", "きれいな", "上品な", "落ち着いた上品な", "おしゃれな", "かっこいい", "モダンな", "高級感のある", "滑らかな", "高密度の", "半透明の", "ガラスの", "光る", "ゆったりした", "プレゼン向けの"]
