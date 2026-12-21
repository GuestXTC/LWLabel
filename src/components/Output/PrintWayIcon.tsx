import {
  ArrowUpTrayIcon,
  DevicePhoneMobileIcon,
  GlobeAltIcon,
  PrinterIcon,
  ServerStackIcon,
  SignalIcon,
} from "@heroicons/react/24/outline";
import type { PrintWay } from "../../lib/printTarget";

/** One outline icon per print connection way, shared by the output dialog and print station. */
export function PrintWayIcon({
  way,
  className = "h-[18px] w-[18px]",
}: {
  way: PrintWay;
  className?: string;
}) {
  const cls = `shrink-0 ${className}`;
  switch (way) {
    case "network":
      return <SignalIcon aria-hidden="true" className={cls} />;
    case "local":
      return <DevicePhoneMobileIcon aria-hidden="true" className={cls} />;
    case "usb":
      return <ArrowUpTrayIcon aria-hidden="true" className={cls} />;
    case "server":
      return <ServerStackIcon aria-hidden="true" className={cls} />;
    case "system":
      return <PrinterIcon aria-hidden="true" className={cls} />;
    case "browserprint":
      return <GlobeAltIcon aria-hidden="true" className={cls} />;
  }
}