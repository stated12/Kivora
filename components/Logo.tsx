import Image from "next/image";
export default function Logo({ className = "h-9 w-auto" }: { className?: string }) {
  return <Image src="/brand/kivora-logo.png" alt="Kivora: People, Opportunities, Growth" width={1678} height={522} priority className={className} />;
}
