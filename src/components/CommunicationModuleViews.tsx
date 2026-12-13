import React, { useMemo, useState } from 'react';
import { Megaphone, MessagesSquare, Plus, Send, Ticket } from 'lucide-react';
import type {
  BroadcastCampaign,
  Customer,
  LeadRecord,
  OutboundMessage,
  PortalAdvertisement,
  SupportTicket,
} from '../types/mukleinifi';
import { formatRelativeTime } from '../utils/formatters';
import { EmptyTableState, PerPageFooter, SegmentedTabs, TableSearchBar } from './shared/TableShell';

// ============================================================================
// 1. ADVERTISEMENTS VIEW
// ============================================================================
interface AdvertisementsViewProps {
  tenantId: string;
  advertisements: PortalAdvertisement[];
  onAddAdvertisement: (ad: Omit<PortalAdvertisement, 'id' | 'impressions' | 'createdAt'>) => void;
  onToggleAdvertisement: (id: string) => void;
}

export const AdvertisementsView: React.FC<AdvertisementsViewProps> = ({
  tenantId,
  advertisements,
  onAddAdvertisement,
  onToggleAdvertisement,
}) => {
  const [search, setSearch] = useState('');
  const [perPage, setPerPage] = useState(10);
  const [showForm, setShowForm] = useState(false);

  const [title, setTitle] = useState('');
  const [mediaType, setMediaType] = useState<PortalAdvertisement['mediaType']>('Image');
  const [headline, setHeadline] = useState('');
  const [targetUrl, setTargetUrl] = useState('https://mukleinifi.ug');
  const [durationSec, setDurationSec] = useState('8');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return advertisements.filter(
      (a) => !q || a.title.toLowerCase().includes(q) || a.headline.toLowerCase().includes(q),
    );
  }, [advertisements, search]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !headline.trim()) return;
    onAddAdvertisement({
      tenantId,
      title: title.trim(),
      mediaType,
      headline: headline.trim(),
      targetUrl: targetUrl.trim(),
      durationSec: Math.max(3, Number(durationSec) || 8),
      active: true,
    });
    setTitle('');
    setHeadline('');
    setShowForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Advertisements</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage promotional image &amp; video banners displayed on your hotspot Captive Portal login screen
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((p) => !p)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New advertisement</span>
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Create Captive Portal Advertisement</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Ad Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Weekend Student Promo"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Media Format</label>
              <select
                value={mediaType}
                onChange={(e) => setMediaType(e.target.value as PortalAdvertisement['mediaType'])}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-600 focus:outline-none"
              >
                <option value="Image">Image Banner</option>
                <option value="Video">Short Video Clip</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Display Duration (sec)</label>
              <input
                type="number"
                min={3}
                max={60}
                value={durationSec}
                onChange={(e) => setDurationSec(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Target URL</label>
              <input
                type="text"
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-xs font-medium text-slate-700 mb-1">Banner Headline / Copy</label>
              <input
                type="text"
                required
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="e.g. Stream Premier League HD at UGX 1,000 for 24 hours!"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700">
              Cancel
            </button>
            <button type="submit" className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white">
              Publish Advertisement
            </button>
          </div>
        </form>
      )}

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <TableSearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search advertisements..."
          rightSlot={<span>{filtered.length} advertisement(s)</span>}
        />

        {filtered.length === 0 ? (
          <EmptyTableState icon={Megaphone} title="No advertisements" description="Create a captive portal banner to promote packages or local sponsors." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="px-6 py-3 font-medium">Advertisement</th>
                  <th className="px-4 py-3 font-medium">Format</th>
                  <th className="px-4 py-3 font-medium text-right">Duration</th>
                  <th className="px-4 py-3 font-medium text-right">Impressions</th>
                  <th className="px-4 py-3 font-medium">Created</th>
                  <th className="px-6 py-3 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.slice(0, perPage).map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3.5">
                      <div className="font-semibold text-slate-900">{a.title}</div>
                      <div className="text-[11px] text-slate-500">{a.headline}</div>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">{a.mediaType}</td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-700">{a.durationSec}s</td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-900">
                      {a.impressions.toLocaleString()}
                    </td>
                    <td className="px-4 py-3.5 text-slate-500 tabular-nums">{formatRelativeTime(a.createdAt)}</td>
                    <td className="px-6 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => onToggleAdvertisement(a.id)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                          a.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {a.active ? 'Active' : 'Paused'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PerPageFooter total={filtered.length} perPage={perPage} onPerPageChange={setPerPage} />
      </div>
    </div>
  );
};

// ============================================================================
// 2. MESSAGES VIEW
// ============================================================================
interface MessagesViewProps {
  tenantId: string;
  messages: OutboundMessage[];
  customers: Customer[];
  onSendMessage: (msg: Omit<OutboundMessage, 'id' | 'status' | 'sentAt'>) => void;
}

export const MessagesView: React.FC<MessagesViewProps> = ({
  tenantId,
  messages,
  customers,
  onSendMessage,
}) => {
  const [tab, setTab] = useState<'All' | 'SMS' | 'WhatsApp'>('All');
  const [search, setSearch] = useState('');
  const [perPage, setPerPage] = useState(10);
  const [showForm, setShowForm] = useState(false);

  const [recipient, setRecipient] = useState(customers[0]?.name || '');
  const [phone, setPhone] = useState(customers[0]?.phone || '');
  const [channel, setChannel] = useState<'SMS' | 'WhatsApp'>('SMS');
  const [body, setBody] = useState('');

  const counts = useMemo(
    () => ({
      All: messages.length,
      SMS: messages.filter((m) => m.channel === 'SMS').length,
      WhatsApp: messages.filter((m) => m.channel === 'WhatsApp').length,
    }),
    [messages],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return messages.filter((m) => {
      if (tab !== 'All' && m.channel !== tab) return false;
      if (!q) return true;
      return (
        m.recipient.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q) ||
        m.body.toLowerCase().includes(q)
      );
    });
  }, [messages, search, tab]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!phone.trim() || !body.trim()) return;
    onSendMessage({
      tenantId,
      recipient: recipient.trim() || 'Subscriber',
      phone: phone.trim(),
      channel,
      body: body.trim(),
    });
    setBody('');
    setShowForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Messages</h1>
          <p className="mt-1 text-sm text-slate-500">
            SMS &amp; WhatsApp voucher delivery logs, expiry reminders, and direct subscriber dispatches
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((p) => !p)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
        >
          <Send className="h-3.5 w-3.5" />
          <span>Send message</span>
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Dispatch SMS or WhatsApp Message</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Recipient Name</label>
              <input
                type="text"
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+256 772 000 000"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Channel</label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as 'SMS' | 'WhatsApp')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-600 focus:outline-none"
              >
                <option value="SMS">SMS Gateway</option>
                <option value="WhatsApp">WhatsApp Business</option>
              </select>
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">Message Body</label>
              <textarea
                rows={2}
                required
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Type voucher code, payment confirmation, or support reply..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700">
              Cancel
            </button>
            <button type="submit" className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white">
              Send Now
            </button>
          </div>
        </form>
      )}

      <SegmentedTabs
        activeTab={tab}
        onChange={(id) => setTab(id as typeof tab)}
        tabs={[
          { id: 'All', label: 'All', count: counts.All },
          { id: 'SMS', label: 'SMS', count: counts.SMS },
          { id: 'WhatsApp', label: 'WhatsApp', count: counts.WhatsApp },
        ]}
      />

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <TableSearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search recipient, phone or message text..."
          rightSlot={<span>{filtered.length} message(s)</span>}
        />

        {filtered.length === 0 ? (
          <EmptyTableState icon={MessagesSquare} title="No messages" description="Sent SMS and WhatsApp notifications appear here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="px-6 py-3 font-medium">Recipient</th>
                  <th className="px-4 py-3 font-medium">Phone</th>
                  <th className="px-4 py-3 font-medium">Channel</th>
                  <th className="px-4 py-3 font-medium">Message</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-6 py-3 font-medium text-right">Sent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.slice(0, perPage).map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3.5 font-semibold text-slate-900">{m.recipient}</td>
                    <td className="px-4 py-3.5 font-mono text-slate-600">{m.phone}</td>
                    <td className="px-4 py-3.5 font-medium text-slate-800">{m.channel}</td>
                    <td className="px-4 py-3.5 text-slate-600 max-w-md">{m.body}</td>
                    <td className={`px-4 py-3.5 font-semibold ${m.status === 'Delivered' ? 'text-emerald-700' : m.status === 'Failed' ? 'text-red-600' : 'text-amber-700'}`}>{m.status}</td>
                    <td className="px-6 py-3.5 text-right text-slate-500 tabular-nums">{formatRelativeTime(m.sentAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PerPageFooter total={filtered.length} perPage={perPage} onPerPageChange={setPerPage} />
      </div>
    </div>
  );
};

// ============================================================================
// 3. CAMPAIGNS VIEW
// ============================================================================
interface CampaignsViewProps {
  tenantId: string;
  campaigns: BroadcastCampaign[];
  customers: Customer[];
  leads: LeadRecord[];
  onCreateCampaign: (camp: Omit<BroadcastCampaign, 'id' | 'createdAt'>) => void;
}

export const CampaignsView: React.FC<CampaignsViewProps> = ({
  tenantId,
  campaigns,
  customers,
  leads,
  onCreateCampaign,
}) => {
  const [search, setSearch] = useState('');
  const [perPage, setPerPage] = useState(10);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [channel, setChannel] = useState<'SMS' | 'WhatsApp'>('SMS');
  const [audience, setAudience] = useState<BroadcastCampaign['audience']>('All Customers');
  const [message, setMessage] = useState('');

  const filteredCampaigns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return campaigns.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.channel.toLowerCase().includes(q) ||
        c.audience.toLowerCase().includes(q) ||
        c.message.toLowerCase().includes(q),
    );
  }, [campaigns, search]);

  const estimateCount = (aud: BroadcastCampaign['audience']) => {
    if (aud === 'All Customers') return customers.length;
    if (aud === 'Active Users') return customers.filter((c) => (c.status || 'Active') === 'Active').length;
    if (aud === 'Expired Users') return customers.filter((c) => c.status === 'Expired').length;
    return leads.length;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const recipientsCount = estimateCount(audience);
    if (!name.trim() || !message.trim() || recipientsCount === 0) return;
    onCreateCampaign({
      tenantId,
      name: name.trim(),
      channel,
      audience,
      message: message.trim(),
      recipientsCount,
      status: 'Draft',
    });
    setName('');
    setMessage('');
    setShowForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Campaigns</h1>
          <p className="mt-1 text-sm text-slate-500">
            Launch targeted SMS or WhatsApp promo broadcasts to active, expired, or trial audiences
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((p) => !p)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New campaign</span>
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Launch Broadcast Campaign</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Campaign Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Friday Night Unlimited Promo"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Channel</label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as 'SMS' | 'WhatsApp')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-600 focus:outline-none"
              >
                <option value="SMS">SMS Broadcast</option>
                <option value="WhatsApp">WhatsApp Broadcast</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Target Audience</label>
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value as BroadcastCampaign['audience'])}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-600 focus:outline-none"
              >
                <option value="All Customers">All Customers ({estimateCount('All Customers')})</option>
                <option value="Active Users">Active Users ({estimateCount('Active Users')})</option>
                <option value="Expired Users">Expired Users ({estimateCount('Expired Users')})</option>
                <option value="Leads">Leads ({estimateCount('Leads')})</option>
              </select>
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">Broadcast Message</label>
              <textarea
                rows={2}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Reconnect now and get 20% bonus validity..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700">
              Cancel
            </button>
            <button
              type="submit"
              disabled={estimateCount(audience) === 0}
              className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              Save Campaign ({estimateCount(audience)} recipients)
            </button>
          </div>
        </form>
      )}

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <TableSearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search campaign name, channel, audience..."
          rightSlot={<span>{filteredCampaigns.length} campaign(s)</span>}
        />

        {filteredCampaigns.length === 0 ? (
          <EmptyTableState icon={Megaphone} title="No campaigns yet" description="Launch an SMS or WhatsApp broadcast to re-engage subscribers." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="px-6 py-3 font-medium">Campaign</th>
                  <th className="px-4 py-3 font-medium">Channel</th>
                  <th className="px-4 py-3 font-medium">Audience</th>
                  <th className="px-4 py-3 font-medium text-right">Recipients</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-6 py-3 font-medium text-right">Launched</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCampaigns.slice(0, perPage).map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3.5">
                      <div className="font-semibold text-slate-900">{c.name}</div>
                      <div className="text-[11px] text-slate-500 truncate max-w-md">{c.message}</div>
                    </td>
                    <td className="px-4 py-3.5 font-medium text-slate-700">{c.channel}</td>
                    <td className="px-4 py-3.5 text-slate-700">{c.audience}</td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-900">{c.recipientsCount}</td>
                    <td className={`px-4 py-3.5 font-semibold ${c.status === 'Sent' ? 'text-emerald-700' : 'text-amber-700'}`}>{c.status}</td>
                    <td className="px-6 py-3.5 text-right text-slate-500 tabular-nums">{formatRelativeTime(c.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PerPageFooter total={filteredCampaigns.length} perPage={perPage} onPerPageChange={setPerPage} />
      </div>
    </div>
  );
};

// ============================================================================
// 4. SUPPORT TICKETS VIEW
// ============================================================================
interface TicketsViewProps {
  tenantId: string;
  tickets: SupportTicket[];
  onCreateTicket: (t: Omit<SupportTicket, 'id' | 'ticketNo' | 'createdAt' | 'status'>) => void;
  onUpdateTicketStatus: (id: string, status: SupportTicket['status']) => void;
}

export const TicketsView: React.FC<TicketsViewProps> = ({
  tenantId,
  tickets,
  onCreateTicket,
  onUpdateTicketStatus,
}) => {
  const [tab, setTab] = useState<'All' | SupportTicket['status']>('All');
  const [search, setSearch] = useState('');
  const [perPage, setPerPage] = useState(10);
  const [showForm, setShowForm] = useState(false);

  const [subject, setSubject] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [category, setCategory] = useState<SupportTicket['category']>('Voucher & Login');
  const [priority, setPriority] = useState<SupportTicket['priority']>('Normal');

  const counts = useMemo(
    () => ({
      All: tickets.length,
      Open: tickets.filter((t) => t.status === 'Open').length,
      'In Progress': tickets.filter((t) => t.status === 'In Progress').length,
      Resolved: tickets.filter((t) => t.status === 'Resolved').length,
    }),
    [tickets],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (tab !== 'All' && t.status !== tab) return false;
      if (!q) return true;
      return (
        t.ticketNo.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        t.customerName.toLowerCase().includes(q) ||
        t.phone.toLowerCase().includes(q)
      );
    });
  }, [search, tab, tickets]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) return;
    onCreateTicket({
      tenantId,
      subject: subject.trim(),
      customerName: customerName.trim() || 'Subscriber',
      phone: phone.trim(),
      category,
      priority,
    });
    setSubject('');
    setCustomerName('');
    setShowForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Tickets</h1>
          <p className="mt-1 text-sm text-slate-500">
            Track subscriber connectivity issues, mobile-money reversals, and router outages
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((p) => !p)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New ticket</span>
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Log Support Ticket</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Issue Subject</label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Paid via Airtel Money but voucher SMS delayed"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Customer Name</label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+256 772 000 000"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SupportTicket['category'])}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-600 focus:outline-none"
              >
                <option value="Voucher & Login">Voucher &amp; Login</option>
                <option value="Mobile Money">Mobile Money</option>
                <option value="Slow Speed">Slow Speed</option>
                <option value="Router / Link Down">Router / Link Down</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as SupportTicket['priority'])}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-600 focus:outline-none"
              >
                <option value="Low">Low</option>
                <option value="Normal">Normal</option>
                <option value="High">High</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700">
              Cancel
            </button>
            <button type="submit" className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white">
              Create Ticket
            </button>
          </div>
        </form>
      )}

      <SegmentedTabs
        activeTab={tab}
        onChange={(id) => setTab(id as typeof tab)}
        tabs={[
          { id: 'All', label: 'All', count: counts.All },
          { id: 'Open', label: 'Open', count: counts.Open },
          { id: 'In Progress', label: 'In Progress', count: counts['In Progress'] },
          { id: 'Resolved', label: 'Resolved', count: counts.Resolved },
        ]}
      />

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <TableSearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search ticket #, subject, customer or phone..."
          rightSlot={<span>{filtered.length} ticket(s)</span>}
        />

        {filtered.length === 0 ? (
          <EmptyTableState icon={Ticket} title="No support tickets" description="Customer support requests appear here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="px-6 py-3 font-medium">Ticket #</th>
                  <th className="px-4 py-3 font-medium">Subject &amp; Category</th>
                  <th className="px-4 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 font-medium">Priority</th>
                  <th className="px-4 py-3 font-medium">Created</th>
                  <th className="px-6 py-3 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.slice(0, perPage).map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3.5 font-mono font-semibold text-slate-900">{t.ticketNo}</td>
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-slate-900">{t.subject}</div>
                      <div className="text-[11px] text-slate-500">{t.category}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="text-slate-800">{t.customerName}</div>
                      <div className="font-mono text-[11px] text-slate-500">{t.phone}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`font-semibold ${
                          t.priority === 'High'
                            ? 'text-red-600'
                            : t.priority === 'Normal'
                            ? 'text-amber-700'
                            : 'text-slate-600'
                        }`}
                      >
                        {t.priority}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-slate-500 tabular-nums">{formatRelativeTime(t.createdAt)}</td>
                    <td className="px-6 py-3.5 text-right">
                      <select
                        value={t.status}
                        onChange={(e) => onUpdateTicketStatus(t.id, e.target.value as SupportTicket['status'])}
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800"
                      >
                        <option value="Open">Open</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Resolved">Resolved</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PerPageFooter total={filtered.length} perPage={perPage} onPerPageChange={setPerPage} />
      </div>
    </div>
  );
};
