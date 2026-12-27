import { samples } from "@/samples"
import ListPage from "@/samples/list-page"
import { Code } from "./code"
import { SamplePage } from "./sample"
import { ButtonStates, CheckboxStates, InputStates } from "./states"

export { default as AndonSamplePage } from "@/samples/andon-screen"

export const ControlsPage = () => <SamplePage title="ボタンと選択" items={samples.controls} states={{ button: <ButtonStates />, "check-list": <CheckboxStates /> }} />
export const InputsPage = () => <SamplePage title="入力" items={samples.inputs} states={{ input: <InputStates /> }} />
export const InfoPage = () => <SamplePage title="情報の表示" items={samples.info} />
export const DisplayPage = () => <SamplePage title="表と図" items={samples.display} />
export const AndonCatalogPage = () => <SamplePage title="現場表示" items={samples.andon} />

/** 一覧の画面のひな形。画面全体が見本なので、コードを横に並べる */
export const TemplatePage = () => (
  <div className="flex min-w-0 flex-1 flex-col md:flex-row">
    <ListPage />
    <aside aria-label="コード" className="mb-2 mr-2 flex min-h-0 flex-1 rounded-overlay border border-border bg-surface md:mt-2 md:w-code md:flex-none">
      <Code file="list-page" className="flex-1" />
    </aside>
  </div>
)
