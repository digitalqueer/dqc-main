import type { ComponentProps } from "react";
import FieldInfo from "./FieldInfo";
import { useFieldContext } from "./formHook";
import { CONTROL_CLASSES, LABEL_CLASSES } from "./InputField";
import { useFormFieldId } from "./useFormFieldId";
import { cn } from "./utils";

interface TextAreaFieldProps extends ComponentProps<"fieldset"> {
  label: string;
  placeholder?: string;
  rows?: number;
}

export function TextAreaField({
  label,
  placeholder,
  rows = 4,
  ...props
}: TextAreaFieldProps) {
  const field = useFieldContext<string>();
  const field_id = useFormFieldId(field);

  return (
    <fieldset name={`fieldset__${field_id}`} {...props}>
      <label className={LABEL_CLASSES} htmlFor={field_id}>
        {label}
      </label>
      <textarea
        className={cn(CONTROL_CLASSES, "resize-y")}
        id={field_id}
        rows={rows}
        placeholder={placeholder}
        value={field.state.value}
        onBlur={() => field.handleBlur()}
        onChange={(e) => field.handleChange(e.target.value)}
      />
      <FieldInfo field={field} />
    </fieldset>
  );
}
