import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

/** "School (optional)" + "Section (optional)": side by side from sm, stacked on phones. */
export function SchoolFields({
  school,
  section,
  disabled = false,
}: {
  school?: string | null
  section?: string | null
  disabled?: boolean
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="school">
          School <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Input
          id="school"
          name="school"
          defaultValue={school ?? ""}
          maxLength={80}
          placeholder="e.g. PUP Manila"
          autoComplete="organization"
          disabled={disabled}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="section">
          Section <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Input
          id="section"
          name="section"
          defaultValue={section ?? ""}
          maxLength={40}
          placeholder="e.g. BSIT 3-1"
          disabled={disabled}
        />
      </div>
    </div>
  )
}
