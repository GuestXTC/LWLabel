import { getEntry } from "../registry";

/** The data the firmware encodes from a field, per the registry rule. */
export function firmwareData(type: string, content: string, props?: object): string {
  return getEntry(type)?.firmwareData?.(content, props) ?? content;
}
