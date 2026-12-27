// AIの審査と画面の監査の設定。states には、開いて初めて見える面の開き方を画面ごとに書く
// 送信や保存など、データが変わる操作は書かない
export default {
  states: {
    orders: {
      詳細を開く: async (page) => {
        await page.locator("[data-row]").first().hover()
        await page.locator("[data-row]").first().getByRole("button", { name: /の詳細$/ }).click()
      },
    },
  },
  /** 審査しない画面と、その理由 */
  skip: {
    "catalog-controls": "部品の見本",
    "catalog-inputs": "部品の見本",
    "catalog-info": "部品の見本",
    "catalog-display": "部品の見本",
    "catalog-andon": "部品の見本",
    "catalog-template": "部品の見本",
    "catalog-screen": "部品の見本",
  },
}
