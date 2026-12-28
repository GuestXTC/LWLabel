// Types for the node-only MSIX helpers, so the parity test can import them under the app tsconfig.
export interface MsixLayoutConfig {
  mainBinaryName?: string;
  bundle?: { active?: boolean; externalBin?: string[]; resources?: unknown };
}
export declare function readManifest(): string;
export declare function storeVersion(version: string): string;
export declare function packageVersion(store: string): string;
export declare function stampVersion(manifest: string, version: string): string;
export declare function manifestExecutable(manifest: string): string | undefined;
export declare function manifestLanguages(manifest: string): string[];
export declare function assertMsixOverlaySupported(overlay: MsixLayoutConfig): void;
export declare function shippedResources(base: MsixLayoutConfig, platform?: MsixLayoutConfig, overlay?: MsixLayoutConfig): string[];
