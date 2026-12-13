import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  BarChart3,
  Check,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  CreditCard,
  Menu,
  Network,
  Radio,
  ShieldCheck,
  Signal,
  Smartphone,
  Ticket,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useState } from 'react';

const brands = ['MikroTik', 'Ruijie Reyee', 'TP-Link', 'Ubiquiti UniFi', 'Cambium Networks', 'Cisco', 'D-Link', 'Huawei'];

const productScreens = [
  { title: 'Main Dashboard', theme: 'light', metric: 'UGX 8.42m', label: 'Revenue this month', bars: [35, 58, 46, 77, 52, 88, 67, 95, 74, 100, 83, 92] },
  { title: 'Main Dashboard', theme: 'dark', metric: 'UGX 8.42m', label: 'Revenue this month', bars: [38, 65, 48, 82, 57, 91, 66, 100, 72, 89, 80, 96] },
  { title: 'Router Dashboard', theme: 'light', metric: '14 / 14', label: 'Routers online', bars: [73, 52, 81, 45, 65, 91, 58, 75, 53, 85, 62, 96] },
  { title: 'Router Dashboard', theme: 'dark', metric: '14 / 14', label: 'Routers online', bars: [73, 52, 81, 45, 65, 91, 58, 75, 53, 85, 62, 96] },
  { title: 'Bandwidth Dashboard', theme: 'light', metric: '624 Mbps', label: 'Live bandwidth', bars: [26, 40, 36, 56, 48, 82, 61, 74, 58, 96, 70, 88] },
  { title: 'Bandwidth Dashboard', theme: 'dark', metric: '624 Mbps', label: 'Live bandwidth', bars: [26, 40, 36, 56, 48, 82, 61, 74, 58, 96, 70, 88] },
  { title: 'Top Data Users', theme: 'light', metric: '2.8 TB', label: 'Data used today', bars: [92, 74, 65, 52, 44, 37, 29, 23, 18, 12, 9, 5] },
  { title: 'Top Data Users', theme: 'dark', metric: '2.8 TB', label: 'Data used today', bars: [92, 74, 65, 52, 44, 37, 29, 23, 18, 12, 9, 5] },
  { title: 'Remote Access', theme: 'light', metric: 'Connected', label: 'Secure router access', bars: [28, 40, 34, 52, 47, 69, 55, 76, 62, 84, 71, 93] },
  { title: 'Voucher Table', theme: 'light', metric: '1,248', label: 'Vouchers generated', bars: [42, 58, 51, 69, 61, 78, 65, 83, 74, 91, 81, 97] },
  { title: 'Voucher Table', theme: 'dark', metric: '1,248', label: 'Vouchers generated', bars: [42, 58, 51, 69, 61, 78, 65, 83, 74, 91, 81, 97] },
  { title: 'Voucher PDF Download', theme: 'light', metric: 'Ready to print', label: 'Voucher batch · 200 codes', bars: [25, 42, 36, 61, 48, 72, 59, 80, 66, 91, 75, 98] },
  { title: 'Voucher PDF Download', theme: 'dark', metric: 'Ready to print', label: 'Voucher batch · 200 codes', bars: [25, 42, 36, 61, 48, 72, 59, 80, 66, 91, 75, 98] },
];

const nightEvents = [
  { time: '00:47', title: 'Hotspot voucher sold in Kabale', detail: 'Paid by MTN MoMo, delivered by SMS in seconds.', tag: 'Hotspot billing', amount: '+UGX 1,000', icon: Ticket },
  { time: '01:32', title: 'New PPPoE subscriber provisioned', detail: 'Speed profile, data cap and expiry set from the plan. Nobody typed a config.', tag: 'PPPoE automation', icon: Network },
  { time: '02:15', title: 'Router heartbeat checked, all 14 online', detail: 'MikroTik, TP-Link and UniFi on one screen. A silent router would have raised an alert.', tag: 'Monitoring', icon: Signal },
  { time: '03:58', title: 'Data cap reached on a night plan', detail: 'Speed stepped down automatically. The client can top up without waking anyone.', tag: 'Usage caps', icon: Activity },
  { time: '05:02', title: 'Twelve more vouchers sold before dawn', detail: 'Sold, paid and delivered with no cashier awake.', tag: 'Mobile money', amount: '+UGX 14,500', icon: Smartphone },
  { time: '06:00', title: 'Payments reconciled against the ledger', detail: 'Every shilling matched to a session. Revenue leaks have nowhere to hide.', tag: 'Reconciliation', icon: CircleDollarSign },
  { time: '07:00', title: 'Morning report sent to your phone', detail: 'Sales, data use and router health, already totalled.', tag: 'Reports', icon: BarChart3 },
];

function DashboardPreview({ screen, compact = false }: { screen: (typeof productScreens)[number]; compact?: boolean }) {
  return (
    <div className={`overflow-hidden rounded-2xl border shadow-2xl ${screen.theme === 'dark' ? 'border-slate-700 bg-[#0c1729] text-slate-100' : 'border-slate-200 bg-white text-slate-900'} ${compact ? 'min-h-48' : ''}`}>
      <div className={`flex items-center gap-1.5 border-b px-4 py-3 ${screen.theme === 'dark' ? 'border-white/10' : 'border-slate-100'}`}>
        <span className="h-2 w-2 rounded-full bg-rose-400" /><span className="h-2 w-2 rounded-full bg-amber-400" /><span className="h-2 w-2 rounded-full bg-emerald-400" />
        <span className={`ml-3 text-[10px] font-semibold ${screen.theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>MUKLEINIFI · {screen.title}</span>
        <span className="ml-auto rounded-md bg-teal-500/10 px-2 py-1 text-[9px] font-semibold text-teal-500">LIVE</span>
      </div>
      <div className="grid grid-cols-[52px_1fr]">
        <div className={`flex flex-col items-center gap-4 border-r py-4 ${screen.theme === 'dark' ? 'border-white/10' : 'border-slate-100'}`}>
          {[Network, BarChart3, Users, CreditCard, Radio].map((Icon, i) => <Icon key={i} className={`h-3.5 w-3.5 ${i === 0 ? 'text-teal-500' : screen.theme === 'dark' ? 'text-slate-600' : 'text-slate-300'}`} />)}
        </div>
        <div className="p-4 sm:p-5">
          <div className={`text-[10px] ${screen.theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>{screen.label}</div>
          <div className="mt-1 flex items-end justify-between gap-3">
            <div className="text-xl font-bold tracking-tight sm:text-2xl">{screen.metric}</div>
            <div className="flex h-12 items-end gap-1 sm:h-16">{screen.bars.map((height, i) => <span key={i} className="w-2 rounded-t-sm bg-gradient-to-t from-teal-700 to-teal-400 opacity-90 sm:w-3" style={{ height: `${height}%` }} />)}</div>
          </div>
          <div className={`mt-4 grid grid-cols-3 gap-2 border-t pt-3 ${screen.theme === 'dark' ? 'border-white/10' : 'border-slate-100'}`}>
            {[['Active users', '1,284'], ['Payments', 'UGX 624k'], ['Routers online', '14 / 14']].map(([label, value]) => <div key={label}><div className={`text-[8px] sm:text-[9px] ${screen.theme === 'dark' ? 'text-slate-500' : 'text-slate-400'}`}>{label}</div><div className="mt-1 text-[10px] font-semibold sm:text-xs">{value}</div></div>)}
          </div>
        </div>
      </div>
    </div>
  );
}

function SectionHeading({ eyebrow, title, detail }: { eyebrow: string; title: string; detail?: string }) {
  return <div className="mx-auto mb-12 max-w-3xl text-center"><div className="mb-3 text-xs font-bold uppercase tracking-[.2em] text-teal-700">{eyebrow}</div><h2 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl lg:text-5xl">{title}</h2>{detail && <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-slate-600">{detail}</p>}</div>;
}

export function LandingPage({ onGetStarted }: { onGetStarted: () => void }) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  return (
    <div className="min-h-screen overflow-hidden bg-white text-slate-900">
      <header className="sticky top-0 z-50 border-b border-slate-200/70 bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between px-5 sm:px-8">
          <a href="#home" className="flex items-center" aria-label="Mukleinifi home"><img src="/assets/aistudio/mukleinifi-logo-horizontal_af7652dd.png" alt="Mukleinifi Hotspot Billing" className="h-10 w-auto" /></a>
          <nav className={`${mobileNavOpen ? 'absolute left-0 right-0 top-[72px] flex flex-col border-b border-slate-200 bg-white p-5 shadow-xl' : 'hidden'} gap-7 text-sm font-medium text-slate-600 md:static md:flex md:flex-row md:items-center md:border-0 md:bg-transparent md:p-0 md:shadow-none`} aria-label="Main navigation">
            {['Features', 'Solutions', 'Pricing', 'Partners', 'Blog'].map((item) => <a key={item} href={`#${item.toLowerCase()}`} onClick={() => setMobileNavOpen(false)} className="transition hover:text-teal-700">{item}</a>)}
            <button onClick={onGetStarted} className="rounded-lg bg-teal-700 px-5 py-2.5 font-semibold text-white shadow-lg shadow-teal-800/15 transition hover:bg-teal-800">Get Started <ArrowRight className="ml-1 inline h-4 w-4" /></button>
          </nav>
          <button className="rounded-lg p-2 text-slate-700 md:hidden" aria-label={mobileNavOpen ? 'Close menu' : 'Open menu'} onClick={() => setMobileNavOpen((open) => !open)}>{mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}</button>
        </div>
      </header>

      <main id="home">
        <section className="relative isolate bg-[#f5faf9]">
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_80%_30%,rgba(20,184,166,.15),transparent_38%),radial-gradient(ellipse_at_5%_90%,rgba(14,116,144,.08),transparent_30%)]" />
          <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-[.92fr_1.08fr] lg:gap-16 lg:py-28">
            <div>
              <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-teal-200 bg-white/80 px-3 py-1.5 text-xs font-semibold text-teal-800"><span className="h-1.5 w-1.5 rounded-full bg-teal-500" />Built for the networks that keep Africa connected</div>
              <h1 className="max-w-2xl text-4xl font-extrabold leading-[1.08] tracking-[-.045em] text-slate-950 sm:text-5xl lg:text-[62px]">#1 Hotspot Billing System &amp; ISP Automation Platform</h1>
              <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">Mukleinifi is the most advanced Hotspot and ISP Automation Platform, built to manage, automate, and grow any network.</p>
              <div className="mt-8 flex flex-wrap items-center gap-4"><button onClick={onGetStarted} className="rounded-xl bg-teal-700 px-6 py-3.5 text-sm font-bold text-white shadow-xl shadow-teal-900/15 transition hover:-translate-y-0.5 hover:bg-teal-800">Start For Free <ArrowRight className="ml-2 inline h-4 w-4" /></button><a href="#features" className="inline-flex items-center gap-2 px-2 py-3 text-sm font-semibold text-slate-700 hover:text-teal-700">Explore platform <ChevronRight className="h-4 w-4" /></a></div>
              <div className="mt-8 flex items-center gap-3 text-xs text-slate-500"><div className="flex -space-x-2">{['MK', 'RR', 'TP'].map((v) => <span key={v} className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#f5faf9] bg-slate-200 text-[9px] font-bold text-slate-600">{v}</span>)}</div>Works with the routers you already run</div>
            </div>
            <div className="relative mx-auto w-full max-w-2xl lg:ml-auto">
              <div className="absolute -inset-5 rounded-[2rem] bg-gradient-to-br from-teal-200/50 via-cyan-100/40 to-slate-200/40 blur-xl" />
              <div className="relative rotate-[-1deg]"><DashboardPreview screen={productScreens[0]} /><div className="absolute -bottom-7 -left-3 w-[46%] rotate-[3deg] sm:-left-8"><DashboardPreview screen={productScreens[2]} compact /></div><div className="absolute -right-2 top-10 hidden w-[34%] rotate-[4deg] sm:block"><div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl"><div className="flex items-center gap-2 text-[10px] font-semibold text-slate-500"><span className="h-2 w-2 rounded-full bg-emerald-500" />ROUTER HEALTH</div><div className="mt-4 text-2xl font-bold text-slate-900">14 <span className="text-sm font-medium text-slate-400">online</span></div><div className="mt-3 h-1.5 rounded-full bg-slate-100"><div className="h-full w-full rounded-full bg-emerald-500" /></div><div className="mt-3 flex justify-between text-[9px] text-slate-400"><span>Status</span><span>All routers online</span></div></div></div></div>
            </div>
          </div>
        </section>

        <section className="border-y border-slate-100 bg-white py-7"><div className="mx-auto max-w-7xl px-5 sm:px-8"><p className="text-center text-[10px] font-bold uppercase tracking-[.22em] text-slate-400">Works with the routers you already run</p><div className="mt-5 flex flex-wrap items-center justify-center gap-x-8 gap-y-4 text-sm font-bold tracking-tight text-slate-500 sm:gap-x-12">{brands.map((brand, i) => <span key={i} className="whitespace-nowrap">{brand}</span>)}</div></div></section>

        <section className="px-5 py-20 sm:px-8 sm:py-28" id="solutions"><div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[.8fr_1.2fr]"><div><div className="mb-3 text-xs font-bold uppercase tracking-[.2em] text-teal-700">One platform. Your whole operation.</div><h2 className="text-3xl font-bold leading-tight tracking-tight text-slate-950 sm:text-4xl">Stop juggling systems. Start scaling your network.</h2><p className="mt-5 text-base leading-7 text-slate-600">Manual PPPoE onboarding, chasing payments, mixed router brands and revenue leaks: running an ISP means fighting five systems at once.</p><p className="mt-4 text-base leading-7 text-slate-600">Mukleinifi is the ISP management software that replaces that whole stack with one automated platform, so you get your time back and your margins up.</p><a href="#features" className="mt-7 inline-flex items-center gap-2 text-sm font-bold text-teal-700">See what Mukleinifi can do <ArrowRight className="h-4 w-4" /></a></div><div className="grid grid-cols-2 gap-3 sm:gap-4">{productScreens.map((screen, i) => <div key={`${screen.title}-${screen.theme}-${i}`} className={i === 8 ? 'col-span-2 sm:col-span-1' : ''}><DashboardPreview screen={screen} compact /><div className="mt-2 text-[11px] font-semibold text-slate-500">{screen.title}{screen.theme === 'light' ? ' Light' : ' Dark'}</div></div>)}</div></div></section>

        <section className="bg-[#071927] px-5 py-20 text-white sm:px-8 sm:py-28"><div className="mx-auto max-w-7xl"><div className="grid gap-12 lg:grid-cols-[.78fr_1.22fr]"><div className="lg:sticky lg:top-28 lg:self-start"><div className="mb-3 text-xs font-bold uppercase tracking-[.2em] text-teal-300">Always on, even when you aren't</div><h2 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">Your network worked the night shift.</h2><p className="mt-5 text-base leading-7 text-slate-300">Billing, provisioning, monitoring and reconciliation run on their own. This is a quiet Tuesday in Kampala; swap MTN MoMo for M-PESA and it is Nairobi.</p><div className="mt-8 rounded-2xl border border-white/10 bg-white/[.04] p-5"><div className="text-xs font-medium text-slate-400">Last night's takings</div><div className="mt-1 text-3xl font-bold tracking-tight">UGX 214,300</div><div className="mt-2 text-xs text-slate-400">One night, as logged by Mukleinifi</div><div className="mt-5 flex items-center gap-2 border-t border-white/10 pt-4 text-xs text-teal-300"><Clock3 className="h-4 w-4" />00:00 to 08:12</div></div></div><div className="relative pl-5 sm:pl-8"><div className="absolute bottom-7 left-[7px] top-7 w-px bg-gradient-to-b from-teal-400/80 via-teal-500/30 to-transparent sm:left-[11px]" />{nightEvents.map((event) => <article key={event.time} className="relative pb-7 last:pb-0"><span className="absolute -left-5 top-1 flex h-4 w-4 items-center justify-center rounded-full border border-teal-400/60 bg-[#071927] sm:-left-8"><span className="h-1.5 w-1.5 rounded-full bg-teal-300" /></span><div className="rounded-2xl border border-white/10 bg-white/[.035] p-4 transition hover:border-teal-400/30 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div className="flex items-center gap-2.5"><span className="rounded-lg bg-teal-400/10 p-2 text-teal-300"><event.icon className="h-4 w-4" /></span><div><div className="text-[10px] font-bold tracking-wider text-teal-300">{event.time}</div><h3 className="mt-0.5 text-sm font-semibold text-white sm:text-base">{event.title}</h3></div></div>{event.amount && <span className="text-sm font-bold text-emerald-300">{event.amount}</span>}</div><p className="ml-11 mt-2 max-w-xl text-xs leading-5 text-slate-400 sm:text-sm">{event.detail}</p><div className="ml-11 mt-3 inline-flex rounded-full border border-white/10 px-2.5 py-1 text-[10px] font-medium text-slate-400">{event.tag}</div></div></article>)}<div className="relative mt-2 rounded-2xl border border-teal-400/20 bg-teal-400/[.07] p-5"><div className="text-[10px] font-bold uppercase tracking-widest text-teal-300">08:12</div><p className="mt-1 text-base font-semibold">You wake up. Everything above already happened.</p></div></div></div></div></section>

        <section id="partners" className="bg-slate-50 px-5 py-20 sm:px-8 sm:py-28"><div className="mx-auto max-w-7xl"><SectionHeading eyebrow="Bring your own infrastructure" title="Runs on the routers you already own" detail="No rip and replace. The big four stacks get first-class drivers; everything else speaks RADIUS." /><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[
          { name: 'MikroTik', text: 'RouterOS API and cloud RADIUS, down to queue and profile level.', tags: ['PPPoE automation', 'Bandwidth profiles', 'Cloud user management'], icon: Network },
          { name: 'Ruijie Reyee', text: "Cloud-managed WiFi with Mukleinifi's captive portal in front of it.", tags: ['Captive portal', 'Voucher management', 'Usage analytics'], icon: Signal },
          { name: 'TP-Link Omada', text: 'Omada SDN controller paired with Mukleinifi’s RADIUS portal.', tags: ['RADIUS portal', 'Payment gateway', 'User management'], icon: Radio },
          { name: 'Ubiquiti UniFi', text: "UniFi's controller, plus the hotspot billing it never shipped.", tags: ['Hotspot billing', 'Mobile money', 'Client tracking'], icon: Activity },
        ].map((partner) => <article key={partner.name} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-lg"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700"><partner.icon className="h-5 w-5" /></div><h3 className="mt-4 text-lg font-bold">{partner.name}</h3><p className="mt-2 min-h-[60px] text-sm leading-6 text-slate-600">{partner.text}</p><div className="mt-4 space-y-2 border-t border-slate-100 pt-4">{partner.tags.map((tag) => <div key={tag} className="flex items-center gap-2 text-xs text-slate-600"><Check className="h-3.5 w-3.5 text-teal-600" />{tag}</div>)}</div></article>)}</div><div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 sm:flex sm:items-center sm:justify-between"><p className="max-w-2xl text-sm leading-6 text-slate-600">Cisco, Huawei, D-Link, Cambium and anything else that can point at an AAA server connect over standard RADIUS.</p><div className="mt-4 flex flex-wrap gap-2 sm:mt-0">{['Cisco', 'Huawei', 'D-Link', 'Cambium Networks'].map((brand) => <span key={brand} className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600">{brand}</span>)}</div></div></div></section>

        <section id="features" className="px-5 py-20 sm:px-8 sm:py-28"><div className="mx-auto max-w-7xl"><SectionHeading eyebrow="The engine for the whole operation" title="One platform for access, sales and the books" detail="Billing is the start. Access, monitoring, sales and the books run in the same place." /><div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">{[
          { title: 'PPPoE and hotspot, one system', text: 'Subscribers with caps, speeds and expiry dates next to walk-in voucher sales. Both access methods bill themselves from the same dashboard.', icon: Network, image: productScreens[2] },
          { title: 'Analytics that watch the wire', text: 'Live bandwidth, router CPU and top data users beside the revenue they generate. When something goes quiet you see it before the phone rings.', icon: BarChart3, image: productScreens[4] },
          { title: 'Billing and invoicing', text: 'M-PESA, MTN MoMo and Airtel Money, cards and bank transfers, reconciled into invoices and reminders on their own.', icon: Banknote },
          { title: 'Cloud RADIUS core', text: 'One AAA brain behind every router brand you run, with nothing to host yourself.', icon: ShieldCheck },
          { title: 'Agents and POS', text: 'Ground teams sell for cash; the buyer gets a voucher by SMS and the sale lands in your ledger.', icon: Wallet },
          { title: 'Voucher printing', text: 'QR or classic layouts, generated and printed in batches for cafes, hotels and events.', icon: Ticket, image: productScreens[11] },
        ].map((feature) => <article key={feature.title} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="p-6"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700"><feature.icon className="h-5 w-5" /></div><h3 className="mt-4 text-lg font-bold">{feature.title}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{feature.text}</p></div>{feature.image && <div className="px-4 pb-4"><DashboardPreview screen={feature.image} compact /></div>}</article>)}</div></div></section>

        <section id="pricing" className="bg-[#f5faf9] px-5 py-20 sm:px-8 sm:py-24"><div className="mx-auto max-w-5xl rounded-[2rem] border border-teal-100 bg-white p-8 text-center shadow-xl shadow-teal-900/[.04] sm:p-14"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-700 text-white"><Wallet className="h-6 w-6" /></div><div className="mt-5 text-xs font-bold uppercase tracking-[.2em] text-teal-700">Simple to get started</div><h2 className="mx-auto mt-3 max-w-2xl text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">Grow your network. We’ll handle the busywork.</h2><p className="mx-auto mt-4 max-w-xl text-base leading-7 text-slate-600">Start with the tools to run your ISP in one place. Get started and see how Mukleinifi fits your network.</p><button onClick={onGetStarted} className="mt-7 rounded-xl bg-teal-700 px-7 py-3.5 text-sm font-bold text-white shadow-lg shadow-teal-800/15 transition hover:bg-teal-800">Get Started <ArrowRight className="ml-2 inline h-4 w-4" /></button></div></section>

        <section id="blog" className="px-5 py-16 sm:px-8"><div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-5 rounded-2xl border border-slate-200 p-6 sm:flex-row sm:items-center sm:p-8"><div><div className="text-xs font-bold uppercase tracking-[.2em] text-teal-700">From the Mukleinifi blog</div><h2 className="mt-2 text-xl font-bold">Practical ideas for growing your network</h2><p className="mt-2 text-sm text-slate-600">Network operations, ISP growth and the tools that keep your business moving.</p></div><a href="#home" className="inline-flex items-center gap-2 text-sm font-bold text-teal-700">Explore the platform <ArrowUpRight className="h-4 w-4" /></a></div></section>
      </main>

      <footer className="bg-navy-900 px-5 py-10 text-white sm:px-8"><div className="mx-auto flex max-w-7xl flex-col justify-between gap-6 sm:flex-row sm:items-center"><a href="#home" className="flex items-center"><img src="/assets/aistudio/mukleinifi-logo-horizontal-dark_c6648f0e.png" alt="Mukleinifi Hotspot Billing" className="h-10 w-auto" /></a><p className="text-xs text-slate-400">ISP automation for networks built to grow.</p><button onClick={onGetStarted} className="rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-500">Get Started <ArrowRight className="ml-1 inline h-4 w-4" /></button></div></footer>
    </div>
  );
}
