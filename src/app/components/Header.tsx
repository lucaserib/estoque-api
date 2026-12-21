import React from "react";
import { PageHeader } from "@/components/ui/page-header";

type HeaderProps = {
  name?: string;
  title?: string;
  subtitle?: string;
  children?: React.ReactNode;
};

const Header = ({ name, title, subtitle, children }: HeaderProps) => {
  const displayTitle = title || name;

  if (!displayTitle) return children ? <div className="mb-6 flex flex-wrap justify-end gap-2">{children}</div> : null;
  return <PageHeader title={displayTitle} subtitle={subtitle} actions={children} className="mb-6" />;
};

export default Header;
