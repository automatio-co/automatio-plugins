import { definePlugin, type InputProps, isObjectInputProps } from "sanity"
import type { AutomatioOptions } from "../types/index.d.ts"
import { DocumentPanel } from "./DocumentPanel.tsx"
import { textTargets } from "./targets.ts"

/** Adds the Automatio panel above the form of a document. */
export const automatio = definePlugin<AutomatioOptions | void>(options => ({
  name: "automatio",
  form: {
    components: {
      input: (props: InputProps) => {
        const form = props.renderDefault(props)
        if (props.id !== "root" || !isObjectInputProps(props) || props.readOnly) return form
        const { schemaType } = props
        if (options?.types && !options.types.includes(schemaType.name)) return form
        const targets = textTargets(schemaType.fields)
        if (targets.length === 0) return form
        return (
          <>
            <DocumentPanel input={props} targets={targets} />
            {form}
          </>
        )
      },
    },
  },
}))
