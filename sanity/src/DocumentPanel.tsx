import { type ReactNode, useState } from "react"
import { type ObjectInputProps, set } from "sanity"
import { checkKey, KEYS_PAGE, SITE } from "../../panel/src/api.ts"
import { Panel } from "../../panel/src/Panel.tsx"
import css from "../../panel/src/panel.css?inline"
import { type FieldTarget, toOneLine } from "./targets.ts"

const KEY_PLACE = "automatio:apiKey"
const own = `
.aut-sanity { margin-bottom: 24px; padding: 12px; font-size: 13px; border: 1px solid color-mix(in srgb, currentColor 20%, transparent); border-radius: 4px; }
.aut-sanity > summary { font-weight: 600; cursor: pointer; }
.aut-sanity > div { margin-top: 12px; }
.aut-key { -webkit-text-security: disc; }
`

function savedKey(): string {
  try {
    return localStorage.getItem(KEY_PLACE) ?? ""
  } catch {
    return ""
  }
}

export function DocumentPanel({ input, targets }: { input: ObjectInputProps; targets: FieldTarget[] }): ReactNode {
  const [apiKey, setApiKey] = useState(savedKey)
  const value = input.value as Record<string, unknown> | undefined
  const id = typeof value?._id === "string" ? value._id.replace(/^drafts\./, "") : `new:${input.schemaType.name}`
  return (
    <details className="aut-sanity">
      <style>{css + own}</style>
      <summary>Automatio</summary>
      <div>
        {apiKey ? (
          <>
            <Panel
              apiKey={apiKey}
              targets={targets}
              read={field => (typeof value?.[field] === "string" ? value[field] : "")}
              write={(field, text) => {
                input.onChange(set(targets.find(t => t.id === field)?.oneLine ? toOneLine(text) : text, [field]))
              }}
              storageKey={`automatio:${id}`}
              afterWrite="The draft is saved. Check it before you publish."
            />
            <p className="aut" style={{ marginTop: 12 }}>
              <button
                className="aut-link"
                onClick={() => {
                  localStorage.removeItem(KEY_PLACE)
                  setApiKey("")
                }}
                type="button"
              >
                Remove my API key from this browser
              </button>
            </p>
          </>
        ) : (
          <KeyForm
            onKey={key => {
              localStorage.setItem(KEY_PLACE, key)
              setApiKey(key)
            }}
          />
        )}
      </div>
    </details>
  )
}

function KeyForm({ onKey }: { onKey: (key: string) => void }) {
  const [key, setKey] = useState("")
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function save() {
    setBusy(true)
    setNote(null)
    try {
      await checkKey(key.trim(), AbortSignal.timeout(20_000))
      onKey(key.trim())
    } catch (error) {
      setNote(error instanceof Error ? error.message : String(error))
      setBusy(false)
    }
  }

  return (
    <div className="aut">
      <label>
        <span>Your Automatio API key</span>
        {/* Not a password field: a browser would offer to save the key as a login of this Studio. */}
        <input
          autoComplete="off"
          className="aut-key"
          onChange={event => setKey(event.target.value)}
          spellCheck={false}
          type="text"
          value={key}
        />
      </label>
      <p className="aut-hint">
        Create one at{" "}
        <a href={KEYS_PAGE} rel="noreferrer" target="_blank">
          automatio.ai
        </a>
        . Tick “Agent runs” for tasks, and the web tools for search and pages. It is kept in this browser only and sent
        to Automatio only. Tasks use credits of your account. <a href={`${SITE}/privacy`}>Privacy policy</a>
      </p>
      <button className="aut-main" disabled={busy || !key.trim()} onClick={() => void save()} type="button">
        {busy ? "Checking…" : "Check and save"}
      </button>
      {note && (
        <p className="aut-note" role="alert">
          {note}
        </p>
      )}
    </div>
  )
}
