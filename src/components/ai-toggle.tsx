import { ActionForm, SubmitButton } from "./action-form";
import { Badge } from "./ui";

type Action = (prev: { ok: boolean; message: string } | null, formData: FormData) => Promise<{ ok: boolean; message: string } | null>;

export function AiToggle({
  enabled,
  action,
  onLabel,
  offLabel,
}: {
  enabled: boolean;
  action: Action;
  onLabel: string;
  offLabel: string;
}) {
  return (
    <ActionForm action={action}>
      <input type="hidden" name="enabled" value={enabled ? "false" : "true"} />
      <div className="flex flex-wrap items-center gap-3">
        {enabled ? <Badge color="green">On</Badge> : <Badge color="red">Paused</Badge>}
        <SubmitButton className={enabled ? "btn btn-ghost" : "btn btn-gold"} pendingText="Updating…">
          {enabled ? offLabel : onLabel}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
