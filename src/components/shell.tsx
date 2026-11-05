import { Header } from "@/components/header";
import { StorageMeter } from "@/components/storage-meter";
import type { ReactNode } from "react";

export const Shell = ({
  bar,
  status,
  children,
}: {
  bar: ReactNode;
  status: ReactNode;
  children: ReactNode;
}) => (
  <div className="grid grid-rows-[auto_1fr_auto] h-screen">
    <div className="pb-6">
      <Header />
      <div className="flex justify-between items-center px-6 py-2 border-b  ">{bar}</div>
    </div>
    <div className="min-h-0 overflow-y-auto">{children}</div>
    <footer className="p-4 border-t  flex flex-col md:flex-row justify-between text-xs font-mono bg-gray-50 dark:bg-zinc-900">
      <div className="mb-2 md:mb-0">{status}</div>
      <div className="flex gap-6 items-center">
        <StorageMeter />
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 bg-green-500 rounded-none"></span>
          <span className="uppercase tracking-wider font-bold">System Online</span>
        </div>
        <div className="border-l border-gray-300 dark:border-gray-600 pl-4">v2.4.0</div>
      </div>
    </footer>
  </div>
);
