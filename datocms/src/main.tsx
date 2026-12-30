import { connect, type RenderConfigScreenCtx, type RenderItemFormSidebarPanelCtx } from "datocms-plugin-sdk"
import Button from "datocms-react-ui/Button"
import Canvas from "datocms-react-ui/Canvas"
import FieldWrapper from "datocms-react-ui/FieldWrapper"
import PasswordInput from "datocms-react-ui/PasswordInput"
import "datocms-react-ui/styles.css"
import { type ReactNode, StrictMode, useState } from "react"
import { createRoot } from "react-dom/client"
import { checkKey, KEYS_PAGE, SITE } from "../../panel/src/api.ts"
import { Panel } from "../../panel/src/Panel.tsx"
import "../../panel/src/panel.css"
import { readPath, textFields, toOneLine } from "./fields.ts"

const root = createRoot(document.getElementById("root") as HTMLElement)
const render = (content: ReactNode) => root.render(<StrictMode>{content}</StrictMode>)

const savedKey = (parameters: Record<string, unknown> | null): string =>
  typeof parameters?.apiKey === "string" ? parameters.apiKey : ""

connect({
  renderConfigScreen: ctx => render(<Settings ctx={ctx} />),
  itemFormSidebarPanels: () => [{ id: "automatio", label: "Automatio", startOpen: false }],
  renderItemFormSidebarPanel: (_id, ctx) => render(<Sidebar ctx={ctx} />),
})

function Sidebar({ ctx }: { ctx: RenderItemFormSidebarPanelCtx }) {
  const apiKey = savedKey(ctx.plugin.attributes.parameters)
  if (!apiKey) {
    return (
      <Canvas ctx={ctx}>
        <p>Enter an Automatio API key in the settings of this plugin first.</p>
        <Button label="Open the settings" onClick={() => ctx.navigateTo(`/configuration/plugins/${ctx.plugin.id}/edit`)} />
      </Canvas>
    )
  }
  const own = new Set(ctx.itemType.relationships.fields.data.map(f => f.id))
  const fields = textFields(
    Object.values(ctx.fields).flatMap(f =>
      f && own.has(f.id)
        ? [
            {
              id: f.id,
              label: f.attributes.label,
              apiKey: f.attributes.api_key,
              type: f.attributes.field_type,
              editor: f.attributes.appearance.editor,
              localized: f.attributes.localized,
              position: f.attributes.position,
              isChoice: "enum" in f.attributes.validators,
            },
          ]
        : []
    ),
    ctx.locale
  )
  const find = (id: string) => fields.find(f => f.id === id)
  return (
    <Canvas ctx={ctx}>
      <Panel
        apiKey={apiKey}
        targets={fields}
        read={id => readPath(ctx.formValues, find(id)?.path ?? "")}
        write={async (id, text) => {
          const field = find(id)
          if (!field) return
          await ctx.setFieldValue(field.path, field.oneLine ? toOneLine(text) : text)
          await ctx.scrollToField(field.path.split(".")[0] as string, ctx.locale)
        }}
        storageKey={`automatio:${ctx.item?.id ?? `new:${ctx.itemType.id}`}`}
      />
    </Canvas>
  )
}

function Settings({ ctx }: { ctx: RenderConfigScreenCtx }) {
  const saved = savedKey(ctx.plugin.attributes.parameters)
  const [key, setKey] = useState(saved)
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  async function save() {
    setBusy(true)
    setError(undefined)
    try {
      const { tasks } = await checkKey(key.trim(), AbortSignal.timeout(20_000))
      await ctx.updatePluginParameters({ apiKey: key.trim() })
      await ctx.notice(
        tasks ? "The key works and is saved." : "Saved. This key may search and read pages, but not run tasks."
      )
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Canvas ctx={ctx}>
      <FieldWrapper
        label="Automatio API key"
        error={error}
        hint={
          <>
            Create one at{" "}
            <a href={KEYS_PAGE} target="_blank" rel="noreferrer">
              automatio.ai
            </a>
            . Tick “Agent runs” for tasks, and the web tools for search and pages.
          </>
        }
      >
        <PasswordInput value={key} onChange={value => setKey(value ?? "")} autoComplete="off" placeholder="aut_..." />
      </FieldWrapper>
      <p>
        Everyone who can edit records in this project uses this key and can read it with the tools of their browser. Make
        a key for this project only and give it a credit limit.
      </p>
      <p>
        Tasks, searches and pages use credits of the Automatio account the key belongs to. What an editor types, and the
        field text they tick, is sent to Automatio. <a href={`${SITE}/privacy`}>Privacy policy</a>
      </p>
      <Button
        label={busy ? "Checking…" : "Check and save"}
        disabled={busy || !key.trim() || key.trim() === saved}
        onClick={() => void save()}
      />
    </Canvas>
  )
}
