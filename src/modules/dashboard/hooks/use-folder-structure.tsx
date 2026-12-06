import { useLocation } from "@tanstack/react-router";

export const useFolderStructure = () => {
  const { pathname } = useLocation();
  const pathnameParts = pathname.split("/").filter(Boolean);
  // Mounted components still render once with the next route's path while leaving the dashboard.
  if (pathnameParts.at(0) !== "dashboard") return "";
  pathnameParts.shift();

  const newPath = pathnameParts.join("/");
  console.log({ newPath });
  return newPath;
};
