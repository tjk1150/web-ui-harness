// One problem found while reading a harness file. `field` is a dotted path such as "layers.button.product[0]".
export interface FormatProblem {
  file: string;
  field: string;
  message: string;
  policy?: string;
}

export type JsonObject = Record<string, unknown>;
