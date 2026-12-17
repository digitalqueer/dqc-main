import {
  createFormHook,
  createFormHookContexts,
} from "@tanstack/react-form-start";
import { Form } from "./Form";
import { FormActions } from "./FormActions";
import { SelectField } from "./SelectField";
import { TextAreaField } from "./TextAreaField";
import { TextField } from "./TextField";

export const { fieldContext, formContext, useFieldContext, useFormContext } =
  createFormHookContexts();

/** `useForm` with the app's field and footer components, e.g. `<field.TextField>`. */
export const { useAppForm, withForm } = createFormHook({
  fieldComponents: {
    TextField,
    TextAreaField,
    SelectField,
  },
  formComponents: {
    Form,
    FormActions,
  },
  fieldContext,
  formContext,
});
