import type { Dataset, DatasetColumn } from "@dqc/data-contract";
import FieldInfo from "@dqc/ui/FieldInfo";
import { useFieldContext } from "@dqc/ui/form";
import { LABEL_CLASSES } from "@dqc/ui/InputField";
import { Select } from "@dqc/ui/Select";
import { useFormFieldId } from "@dqc/ui/useFormFieldId";
import {
  DATASET_TABLE_PAGE_SIZES,
  type DatasetTablePageSize,
  formatCount,
} from "@/lib/dataset-tables";
import { datasetTableBlockSchema, type PageBlockOf } from "@/lib/pages";
import type { BlockFieldsProps } from "./types";
import { useBlockForm } from "./useBlockForm";

const CHECKBOX_CLASSES =
  "mt-0.5 size-5 shrink-0 rounded-none border accent-white outline-offset-2 focus:outline-1 focus:outline-white disabled:opacity-60";

/** Which dataset: picking another shows all of its columns. */
function DatasetField({ catalog }: { catalog: Dataset[] | null }) {
  const field = useFieldContext<string>();
  const field_id = useFormFieldId(field);
  const value = field.state.value;
  const is_known = catalog?.some(({ id }) => id === value) ?? false;
  return (
    <fieldset>
      <label className={LABEL_CLASSES} htmlFor={field_id}>
        Dataset
      </label>
      <Select
        id={field_id}
        value={value}
        onBlur={() => field.handleBlur()}
        onChange={(e) => {
          // Another dataset's columns are different.
          field.form.setFieldValue("columns", []);
          field.handleChange(e.target.value);
        }}
      >
        <option value="" disabled>
          Pick a dataset
        </option>
        {catalog?.map((dataset) => (
          <option key={dataset.id} value={dataset.id}>
            {dataset.name} ({formatCount(dataset.rowCount)} rows)
          </option>
        ))}
        {value && !is_known && (
          <option value={value}>
            {value}
            {catalog ? " (not on the data platform)" : ""}
          </option>
        )}
      </Select>
      <FieldInfo field={field} />
    </fieldset>
  );
}

/** Rows per page: a number, so not SelectField (which holds strings). */
function PageSizeField() {
  const field = useFieldContext<DatasetTablePageSize>();
  const field_id = useFormFieldId(field);
  return (
    <fieldset className="self-start">
      <label className={LABEL_CLASSES} htmlFor={field_id}>
        Rows per page
      </label>
      <Select
        id={field_id}
        value={String(field.state.value)}
        onBlur={() => field.handleBlur()}
        onChange={(e) =>
          field.handleChange(Number(e.target.value) as DatasetTablePageSize)
        }
      >
        {DATASET_TABLE_PAGE_SIZES.map((size) => (
          <option key={size} value={size}>
            {size}
          </option>
        ))}
      </Select>
      <FieldInfo field={field} />
    </fieldset>
  );
}

/**
 * Which columns to show. Every one is checked while the block stores none,
 * which shows them all, including columns the dataset gains later.
 */
function ColumnsField({ columns }: { columns: DatasetColumn[] }) {
  const field = useFieldContext<string[]>();
  const field_id = useFormFieldId(field);
  const keys = columns.map(({ key }) => key);
  // As the table reads them (shownColumns): unknown keys don't count.
  const stored = field.state.value.filter((key) => keys.includes(key));
  const shown = stored.length > 0 ? stored : keys;

  const toggle = (key: string, is_checked: boolean) => {
    const next = keys.filter((column) =>
      column === key ? is_checked : shown.includes(column),
    );
    field.handleChange(next.length === keys.length ? [] : next);
  };

  return (
    <fieldset aria-describedby={`${field_id}__description`}>
      <legend className={LABEL_CLASSES}>Columns</legend>
      <p
        id={`${field_id}__description`}
        className="mb-1 ml-0.5 text-sm opacity-80"
      >
        Uncheck the ones to leave out. While they're all checked, columns the
        dataset gains later show too.
      </p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {columns.map((column) => {
          const is_checked = shown.includes(column.key);
          const id = `${field_id}__${column.key}`;
          return (
            <div key={column.key} className="flex items-start gap-2">
              <input
                type="checkbox"
                id={id}
                className={CHECKBOX_CLASSES}
                checked={is_checked}
                // A table needs a column.
                disabled={is_checked && shown.length === 1}
                onBlur={() => field.handleBlur()}
                onChange={(e) => toggle(column.key, e.target.checked)}
              />
              <label htmlFor={id}>
                {column.label}
                {column.description && (
                  <span className="block text-sm opacity-80">
                    {column.description}
                  </span>
                )}
              </label>
            </div>
          );
        })}
      </div>
      <FieldInfo field={field} />
    </fieldset>
  );
}

export function DatasetTableFields({
  block,
  on_change,
  reveal_errors,
  preview_data,
}: BlockFieldsProps<PageBlockOf<"dataset_table">>) {
  const form = useBlockForm(
    block,
    datasetTableBlockSchema,
    on_change,
    reveal_errors,
  );
  const { catalog, problem } = preview_data.datasets;

  return (
    <form.AppForm>
      {problem && (
        <p role="status" className="text-sm text-yellow-200">
          {problem}
        </p>
      )}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_10rem]">
        <form.AppField name="dataset">
          {() => <DatasetField catalog={catalog} />}
        </form.AppField>
        <form.AppField name="pageSize">{() => <PageSizeField />}</form.AppField>
      </div>
      <form.AppField name="heading">
        {(field) => (
          <field.TextField
            label="Heading (optional)"
            description="Shown above the table"
            placeholder="Anti-trans bills"
            autoComplete="off"
          />
        )}
      </form.AppField>
      <form.Subscribe selector={(state) => state.values.dataset}>
        {(dataset_id) => {
          const dataset = catalog?.find(({ id }) => id === dataset_id);
          if (!dataset) return null;
          return (
            <>
              <p className="text-sm text-neutral-300">
                {dataset.description}
                {dataset.source && ` From ${dataset.source}.`}
              </p>
              <form.AppField name="columns">
                {() => <ColumnsField columns={dataset.columns} />}
              </form.AppField>
            </>
          );
        }}
      </form.Subscribe>
      <p className="text-sm text-neutral-300">
        Visitors page through the rows. They come from DQC's data platform, and
        are at most a minute old.
      </p>
    </form.AppForm>
  );
}
