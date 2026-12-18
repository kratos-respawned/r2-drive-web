import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { RiArrowDownSFill, RiCheckLine, RiGridFill, RiListUnordered } from "@remixicon/react";
import { useExplorerStore, type SortField } from "./store/explorer-store";

export const sortLabels: Record<SortField, string> = {
  name: "Name",
  kind: "Kind",
  size: "Size",
  modified: "Modified",
};

export const ViewOptions = () => {
  const view = useExplorerStore((s) => s.view);
  const setView = useExplorerStore((s) => s.setView);
  const sortField = useExplorerStore((s) => s.sortField);
  const setSortField = useExplorerStore((s) => s.setSortField);
  const showHidden = useExplorerStore((s) => s.showHidden);
  const toggleHidden = useExplorerStore((s) => s.toggleHidden);

  return (
    <ButtonGroup>
      <Button
        variant="outline"
        size="icon"
        aria-label="Icons"
        aria-pressed={view === "icons"}
        className={view === "icons" ? "bg-muted" : undefined}
        onClick={() => setView("icons")}
      >
        <RiGridFill />
      </Button>
      <Button
        variant="outline"
        size="icon"
        aria-label="List"
        aria-pressed={view === "list"}
        className={view === "list" ? "bg-muted" : undefined}
        onClick={() => setView("list")}
      >
        <RiListUnordered />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline">
            View
            <RiArrowDownSFill />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel>Sort by</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={sortField}
            onValueChange={(value) => setSortField(value as SortField)}
          >
            {Object.entries(sortLabels).map(([field, label]) => (
              <DropdownMenuRadioItem key={field} value={field}>
                {label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuCheckboxItem
            className="whitespace-nowrap pr-2 [&>[data-slot=dropdown-menu-checkbox-item-indicator]]:hidden"
            checked={showHidden}
            onCheckedChange={toggleHidden}
          >
            Show hidden files
            <span className="ml-auto flex items-center gap-2">
              {showHidden && <RiCheckLine />}
              <KbdGroup>
                <Kbd>⌘</Kbd>
                <Kbd>⇧</Kbd>
                <Kbd>.</Kbd>
              </KbdGroup>
            </span>
          </DropdownMenuCheckboxItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </ButtonGroup>
  );
};
