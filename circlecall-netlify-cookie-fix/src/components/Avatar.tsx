export type Person = { id: string; display_name: string; avatar_url: string | null };

export default function Avatar({ name, url, size = 44 }: { name: string; url?: string | null; size?: number }) {
  const hue = ([...name].reduce((a, c) => a + c.charCodeAt(0), 0) * 37) % 360;
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" referrerPolicy="no-referrer" style={{ width: size, height: size }} className="rounded-full object-cover" />;
  }
  return (
    <div
      aria-hidden
      style={{ width: size, height: size, fontSize: size / 2.4, background: `linear-gradient(135deg, hsl(${hue} 65% 55%), hsl(${(hue + 55) % 360} 65% 42%))` }}
      className="grid shrink-0 select-none place-items-center rounded-full font-semibold text-white"
    >
      {name.slice(0, 1).toUpperCase()}
    </div>
  );
}
