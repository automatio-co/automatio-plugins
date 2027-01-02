import { defineWidgetConfig } from "@medusajs/admin-sdk"
import type { AdminProduct, DetailWidgetProps } from "@medusajs/framework/types"
import { Button, Container, Heading, Label, Text, Textarea, toast } from "@medusajs/ui"
import { useEffect, useRef, useState } from "react"
import { askForText, textOnly } from "../lib/answer"
import { sdk } from "../lib/sdk"

interface Task {
  id: string
  status: string
  result: string | null
  creditsSpent: number
  withheld: boolean
}

const POLL_MS = 4000
const DEFAULT =
  "Look up this product on the web, first on the maker's own site. Write a product description of about 80 words with facts you found. Leave out what you could not confirm."

function problemOf(task: Task): string | null {
  if (task.status === "failed") return `The task failed. ${task.result ?? ""}`.trim()
  if (task.status === "cancelled") return "The task was stopped in Automatio."
  if (task.status === "awaiting_input") return "The agent has a question. Answer it in Automatio."
  if (task.withheld) return "Automatio did not hand the answer to this key. You can read it there."
  return task.result ? null : "The task ended without an answer."
}

function goalFor(instruction: string, product: AdminProduct): string {
  const facts = [
    ["Title", product.title],
    ["Subtitle", product.subtitle],
    ["Description now", product.description],
    ["Brand or collection", product.collection?.title],
    ["Material", product.material],
    ["Codes", product.variants?.flatMap(v => [v.sku, v.ean, v.upc]).filter(Boolean).slice(0, 10).join(", ")],
  ].filter(([, value]) => value)
  return askForText(`${instruction.trim()}\n\nThe product:\n${facts.map(([k, v]) => `${k}: ${v}`).join("\n")}`)
}

const ProductResearch = ({ data: product }: DetailWidgetProps<AdminProduct>) => {
  const [instruction, setInstruction] = useState(DEFAULT)
  const [task, setTask] = useState<Task | null>(null)
  const [working, setWorking] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [text, setText] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const run = useRef<AbortController | null>(null)
  useEffect(() => () => run.current?.abort(), [])

  async function start() {
    const controller = new AbortController()
    run.current = controller
    const { signal } = controller
    setWorking(true)
    setProblem(null)
    setText(null)
    setTask(null)
    try {
      let { task: seen } = await sdk.client.fetch<{ task: Task }>("/admin/automatio/tasks", {
        method: "POST",
        body: { goal: goalFor(instruction, product), idempotency_key: `medusa-${crypto.randomUUID()}` },
        signal,
      })
      while (seen.status === "running") {
        setTask(seen)
        await new Promise(resolve => setTimeout(resolve, POLL_MS))
        signal.throwIfAborted()
        seen = (await sdk.client.fetch<{ task: Task }>(`/admin/automatio/tasks/${seen.id}`, { signal })).task
      }
      setTask(seen)
      const found = problemOf(seen)
      if (found) setProblem(found)
      else setText(textOnly(seen.result ?? ""))
    } catch (error) {
      if (!signal.aborted) setProblem(error instanceof Error ? error.message : String(error))
    } finally {
      if (!signal.aborted) setWorking(false)
    }
  }

  function stop() {
    run.current?.abort()
    setWorking(false)
    setProblem("No longer waiting here. The task itself goes on; stop it in Automatio.")
  }

  async function save() {
    if (!text?.trim()) return
    setSaving(true)
    try {
      await sdk.admin.product.update(product.id, { description: text.trim() })
      toast.success("The description is saved.")
      // The page above shows the product as it was loaded.
      window.location.reload()
    } catch (error) {
      setSaving(false)
      toast.error(error instanceof Error ? error.message : String(error))
    }
  }

  const link = task && (
    <a className="text-ui-fg-interactive" href={`https://automatio.ai/chat/${task.id}`} target="_blank" rel="noreferrer">
      Open the task in Automatio
    </a>
  )

  return (
    <Container className="flex flex-col gap-y-3 px-6 py-4">
      <Heading level="h2">Research with Automatio</Heading>
      <Label htmlFor="automatio-instruction" size="small">
        What should the agent find out or write?
      </Label>
      <Textarea
        id="automatio-instruction"
        rows={4}
        value={instruction}
        disabled={working}
        onChange={event => setInstruction(event.target.value)}
      />
      <div className="flex gap-x-2">
        <Button size="small" isLoading={working} disabled={!instruction.trim()} onClick={start}>
          Start
        </Button>
        {working && (
          <Button size="small" variant="secondary" onClick={stop}>
            Stop waiting
          </Button>
        )}
      </div>
      <Text size="xsmall" className="text-ui-fg-subtle">
        The text above and this product's title, description, material and codes are sent to Automatio. A task takes from
        ten seconds to many minutes and uses credits. Keep this page open until it ends.
      </Text>
      {working && (
        <Text size="small" role="status">
          The agent is working{task ? `, ${task.creditsSpent} credits so far` : ""}. {link}
        </Text>
      )}
      {problem && (
        <Text size="small" role="alert">
          {problem} {link}
        </Text>
      )}
      {text !== null && (
        <>
          <Label htmlFor="automatio-answer" size="small">
            Answer. Written by an AI model: check the facts before you save.
          </Label>
          <Textarea id="automatio-answer" rows={8} value={text} onChange={event => setText(event.target.value)} />
          <div>
            <Button size="small" variant="secondary" isLoading={saving} disabled={!text.trim()} onClick={save}>
              Save as description
            </Button>
          </div>
        </>
      )}
    </Container>
  )
}

export const config = defineWidgetConfig({ zone: "product.details" })

export default ProductResearch
