/**
 * End-to-end API test covering the full marketplace lifecycle across all four roles.
 * Run against a seeded database with the API running:  npm run test:e2e
 */
import crypto from 'crypto';

const BASE = process.env.API_URL ?? 'http://localhost:4000/api';
let passed = 0;

class Client {
  cookies = new Map<string, string>();
  constructor(public name: string) {}
  async req(method: string, path: string, body?: unknown) {
    const res = await fetch(BASE + path, {
      method,
      headers: {
        'content-type': 'application/json',
        cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; '),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const [k, v] = pair.split('=');
      if (v) this.cookies.set(k, v);
      else this.cookies.delete(k);
    }
    const json = await res.json().catch(() => ({}));
    return { status: res.status, body: json as any };
  }
  get = (p: string) => this.req('GET', p);
  post = (p: string, b: unknown = {}) => this.req('POST', p, b);
  patch = (p: string, b: unknown) => this.req('PATCH', p, b);
  del = (p: string) => this.req('DELETE', p);
}

function check(cond: unknown, label: string, extra?: unknown) {
  if (!cond) {
    console.error(`✗ ${label}`, extra !== undefined ? JSON.stringify(extra, null, 2) : '');
    process.exit(1);
  }
  passed++;
  console.log(`✓ ${label}`);
}

async function login(name: string, email: string) {
  const c = new Client(name);
  const r = await c.post('/auth/login', { email, password: 'Password@123' });
  check(r.status === 200, `${name} logs in`, r.body);
  return c;
}

async function main() {
  const anon = new Client('anon');
  check((await anon.get('/health')).status === 200, 'health check');

  // ── Public discovery ──
  const cats = await anon.get('/categories');
  check(cats.body.categories.length >= 6, 'categories listed');
  const catering = cats.body.categories.find((c: any) => c.slug === 'food-catering');
  const decoration = cats.body.categories.find((c: any) => c.slug === 'decoration');
  const featured = await anon.get('/vendors/featured');
  check(featured.body.vendors.length >= 3, 'featured vendors listed');
  const search = await anon.get('/vendors?category=food-catering&city=bengaluru&sort=price_asc');
  check(search.body.vendors.every((v: any) => v.categories.some((c: any) => c.slug === 'food-catering')), 'vendor search filters by category');
  const none = await anon.get('/vendors?q=zzzz-no-match');
  check(none.body.vendors.length === 0 && none.body.meta.total === 0, 'no-result search');
  const detail = await anon.get('/vendors/saffron-and-hearth-catering');
  check(detail.status === 200 && detail.body.vendor.packages.length > 0 && !('taxId' in detail.body.vendor), 'vendor detail hides private fields');
  check((await anon.get('/vendors/blossom-petal-florists')).status === 404, 'pending vendor not public');
  check((await anon.get('/bookings')).status === 401, 'protected route requires auth');

  // ── Registration & validation ──
  const bad = await anon.post('/auth/register', { fullName: 'X', email: 'nope', phone: '1', password: 'short', confirmPassword: 'x', role: 'CUSTOMER', acceptTerms: false });
  check(bad.status === 422 && bad.body.error.details.fields.email, 'register validation errors per field', bad.body);

  const stamp = Date.now();
  const customer = new Client('customer');
  const reg = await customer.post('/auth/register', {
    fullName: 'Test Customer', email: `cust${stamp}@test.dev`, phone: '+91 9988776655', password: 'Password@123', confirmPassword: 'Password@123', role: 'CUSTOMER', acceptTerms: true,
  });
  check(reg.status === 201 && reg.body.user.role === 'CUSTOMER', 'customer registers');
  check((await customer.post('/auth/register', { fullName: 'Dup', email: `cust${stamp}@test.dev`, phone: '+91 9988776655', password: 'Password@123', confirmPassword: 'Password@123', role: 'CUSTOMER', acceptTerms: true })).status === 409, 'duplicate email rejected');
  check((await anon.post('/auth/login', { email: `cust${stamp}@test.dev`, password: 'wrong-pass1' })).body.error.message === 'Invalid email or password', 'generic login failure message');

  const vendor = new Client('vendor');
  const vreg = await vendor.post('/auth/register', {
    fullName: 'Test Vendor', email: `vend${stamp}@test.dev`, phone: '+91 9988776644', password: 'Password@123', confirmPassword: 'Password@123', role: 'VENDOR', businessName: `Test Kitchen ${stamp}`, acceptTerms: true,
  });
  check(vreg.status === 201 && vreg.body.user.vendorProfile, 'vendor registers with profile');

  // ── Vendor onboarding & approval ──
  const early = await vendor.post('/vendor/profile/submit-verification');
  check(early.status === 400 && early.body.error.details.fields, 'incomplete profile cannot be submitted');
  const prof = await vendor.patch('/vendor/profile', {
    description: 'We cook regional feasts for weddings and corporate gatherings with a focus on fresh produce.',
    city: 'Bengaluru', serviceAreas: ['Bengaluru'], categoryIds: [catering.id], registrationNumber: 'REG-TEST-1',
    coverImageUrl: 'https://example.com/cover.jpg', maxGuestCapacity: 600,
  });
  check(prof.status === 200 && prof.body.vendor.categories.length === 1, 'vendor updates profile');
  const pkg = await vendor.post('/vendor/packages', {
    categoryId: catering.id, name: 'Test Feast', price: 700, pricingBasis: 'PER_PLATE', inclusions: ['Buffet'], exclusions: [], highlights: [],
  });
  check(pkg.status === 201, 'vendor creates package');
  check((await vendor.post('/vendor/packages', { categoryId: decoration.id, name: 'Wrong cat', price: 10, pricingBasis: 'PER_EVENT' })).status === 400, 'package outside vendor categories rejected');
  check((await vendor.post('/vendor/profile/submit-verification')).status === 200, 'vendor submits for verification');

  const admin = await login('admin', 'admin@eventhub.dev');
  const pending = await admin.get('/admin/vendors?status=PENDING');
  const myVendor = pending.body.vendors.find((v: any) => v.businessName === `Test Kitchen ${stamp}`);
  check(myVendor && myVendor.user.email.includes('••••'), 'admin sees pending vendor with masked email');
  check((await admin.post(`/admin/vendors/${myVendor.id}/verification`, { action: 'reject' })).status === 422, 'reject requires reason');
  check((await admin.post(`/admin/vendors/${myVendor.id}/verification`, { action: 'approve' })).status === 200, 'admin approves vendor');
  check((await vendor.get('/admin/dashboard')).status === 403, 'vendor cannot access admin');

  // ── Customer creates event ──
  check((await customer.post(`/wishlist/${myVendor.id}`)).status === 201, 'customer saves vendor to wishlist');
  check((await customer.get('/wishlist')).body.vendors.length === 1, 'wishlist lists vendor');
  const pastEvent = await customer.post('/events', {
    title: 'Past', eventType: 'Birthday', startAt: new Date(Date.now() - 86_400_000).toISOString(), address: '1 Test Street', city: 'Bengaluru', guestCount: 10, budget: 1000, services: [],
  });
  check(pastEvent.status === 422 && pastEvent.body.error.details.fields.startAt, 'past event date rejected');
  const eventDate = new Date(Date.now() + 30 * 86_400_000).toISOString();
  const ev = await customer.post('/events', {
    title: 'E2E Anniversary Dinner', eventType: 'Anniversary', startAt: eventDate, venueName: 'Garden Hall', address: '22 MG Road', city: 'Bengaluru', guestCount: 120, budget: 300000, submit: true,
    services: [
      { categoryId: catering.id, requirements: 'Vegetarian dinner buffet for 120 guests', budgetAllocation: 120000, preferredVendorId: myVendor.id },
      { categoryId: decoration.id, requirements: 'Simple floral stage and entrance' },
    ],
  });
  check(ev.status === 201 && ev.body.event.status === 'PLANNING' && ev.body.event.coordinatorId, 'event submitted and coordinator auto-assigned', ev.body);
  const eventId = ev.body.event.id;
  const ws = await customer.get(`/events/${eventId}`);
  check(ws.body.event.requests.length === 2 && ws.body.event.conversationId, 'event workspace with requests and coordinator conversation');
  const cateringReq = ws.body.event.requests.find((r: any) => r.category.slug === 'food-catering');

  // ── Coordinator matching & invitations ──
  const coordEmail = ev.body.event.coordinatorId === (await admin.get('/admin/users?role=COORDINATOR&q=Priya')).body.users[0]?.id ? 'coordinator@eventhub.dev' : 'coordinator2@eventhub.dev';
  const coord = await login('coordinator', coordEmail);
  const other = await login('other coordinator', coordEmail === 'coordinator@eventhub.dev' ? 'coordinator2@eventhub.dev' : 'coordinator@eventhub.dev');
  check((await other.get(`/events/${eventId}`)).status === 404, 'unassigned coordinator cannot see event');
  const matches = await coord.get(`/coordinator/requests/${cateringReq.id}/matches`);
  const mine = matches.body.vendors.find((v: any) => v.id === myVendor.id);
  check(mine && mine.preferred && mine.availability === 'AVAILABLE', 'vendor matching shows preferred available vendor');
  const inv = await coord.post(`/coordinator/requests/${cateringReq.id}/invitations`, { vendorIds: [myVendor.id], message: 'Please quote' });
  check(inv.status === 201 && inv.body.invited === 1, 'coordinator invites vendor');
  check((await coord.post(`/coordinator/requests/${cateringReq.id}/invitations`, { vendorIds: [myVendor.id] })).body.skipped === 1, 'duplicate invitation skipped');

  // ── Vendor quotation ──
  const invites = await vendor.get('/vendor/invitations');
  const invitation = invites.body.invitations.find((i: any) => i.serviceRequest.id === cateringReq.id);
  check(invitation, 'vendor receives invitation');
  const quote = await vendor.post('/vendor/quotations', {
    invitationId: invitation.id, packageId: pkg.body.package.id, scope: 'Vegetarian buffet for 120 guests with live counter',
    items: [{ description: 'Buffet per plate', quantity: 120, unitPrice: 700 }, { description: 'Live counter', quantity: 1, unitPrice: 8000 }],
    validUntil: new Date(Date.now() + 10 * 86_400_000).toISOString(), advancePercent: 40, submit: true, inclusions: ['Staff'], exclusions: [],
  });
  check(quote.status === 201 && Number(quote.body.quotation.amount) === 92000, 'vendor submits itemized quotation', quote.body);
  check((await customer.get(`/requests/${cateringReq.id}/quotations`)).body.quotations.length === 0, 'customer cannot see unshared quotation');
  const revised = await vendor.post(`/vendor/quotations/${quote.body.quotation.id}/revise`, {
    scope: 'Vegetarian buffet for 120 guests with live counter (revised)', items: [{ description: 'Buffet per plate', quantity: 120, unitPrice: 680 }],
    validUntil: new Date(Date.now() + 10 * 86_400_000).toISOString(), advancePercent: 40,
  });
  check(revised.status === 201 && revised.body.quotation.version === 2, 'vendor revises quotation (history kept)');
  const qid = revised.body.quotation.id;
  check((await coord.post(`/quotations/${qid}/share`)).status === 200, 'coordinator shares quotation');

  // ── Customer compares & accepts ──
  const cmp = await customer.get(`/requests/${cateringReq.id}/quotations`);
  check(cmp.body.quotations.length === 1 && cmp.body.quotations[0].id === qid, 'customer sees shared quotation only');
  check((await coord.post(`/quotations/${qid}/accept`)).status === 403, 'coordinator cannot accept quotations');
  const acc = await customer.post(`/quotations/${qid}/accept`);
  check(acc.status === 201 && acc.body.booking.status === 'PAYMENT_PENDING', 'customer accepts → booking created', acc.body);
  const bookingId = acc.body.booking.id;
  const again = await customer.post(`/quotations/${qid}/accept`);
  check(again.status === 200 && again.body.booking.id === bookingId, 'repeat acceptance is idempotent');

  // ── Payments ──
  const booking = (await customer.get(`/bookings/${bookingId}`)).body.booking;
  check(booking.vendor.email.includes('••••'), 'vendor contact masked before confirmation');
  const key1 = crypto.randomUUID();
  const p1 = await customer.post(`/bookings/${bookingId}/payments`, { method: 'UPI', idempotencyKey: key1 });
  check(p1.status === 201 && p1.body.payment.status === 'PROCESSING' && Number(p1.body.payment.amount) === Number(booking.advanceAmount), 'advance payment initiated for server-computed amount');
  const p1b = await customer.post(`/bookings/${bookingId}/payments`, { method: 'UPI', idempotencyKey: key1 });
  check(p1b.body.payment.id === p1.body.payment.id, 'same idempotency key returns same payment');
  const p1c = await customer.post(`/bookings/${bookingId}/payments`, { method: 'CREDIT_CARD', idempotencyKey: crypto.randomUUID() });
  check(p1c.body.payment.id === p1.body.payment.id, 'in-flight payment reused (no duplicate charge)');
  const fail = await customer.post(`/payments/${p1.body.payment.id}/sandbox`, { outcome: 'declined' });
  check(fail.body.payment.status === 'FAILED', 'declined payment marked failed');
  check((await customer.get(`/bookings/${bookingId}`)).body.booking.status === 'PAYMENT_PENDING', 'failed payment does not confirm booking');
  const p2 = await customer.post(`/bookings/${bookingId}/payments`, { method: 'UPI', idempotencyKey: crypto.randomUUID() });
  const ok = await customer.post(`/payments/${p2.body.payment.id}/sandbox`, { outcome: 'success' });
  check(ok.body.payment.status === 'SUCCESSFUL' && ok.body.payment.booking.status === 'CONFIRMED', 'successful payment confirms booking');
  const confirmed = (await customer.get(`/bookings/${bookingId}`)).body.booking;
  check(confirmed.conversationId && !confirmed.vendor.email.includes('••••'), 'booking conversation opened and contact revealed');
  check((await customer.get(`/events/${eventId}`)).body.event.status === 'PARTIALLY_CONFIRMED', 'event status derived as partially confirmed');

  const p3 = await customer.post(`/bookings/${bookingId}/payments`, { method: 'NET_BANKING', idempotencyKey: crypto.randomUUID() });
  check(p3.body.payment.kind === 'BALANCE', 'balance payment initiated');
  const pend = await customer.post(`/payments/${p3.body.payment.id}/sandbox`, { outcome: 'pending' });
  check(pend.body.payment.status === 'PENDING', 'uncertain payment marked pending');
  const ver = await customer.post(`/payments/${p3.body.payment.id}/verify`);
  check(ver.body.payment.status === 'SUCCESSFUL', 'pending payment reconciled via verify');
  const paid = (await customer.get(`/bookings/${bookingId}`)).body.booking;
  check(paid.balanceDue === 0, 'booking fully paid');
  check(paid.payments.some((p: any) => p.status === 'FAILED'), 'customer sees own failed attempt');
  const vendorView = (await vendor.get(`/bookings/${bookingId}`)).body.booking;
  check(vendorView.payments.length && vendorView.payments.every((p: any) => p.status === 'SUCCESSFUL' && !('failureReason' in p)), 'vendor sees only settled payments');

  // ── Messaging ──
  const msg = await customer.post(`/conversations/${confirmed.conversationId}/messages`, { body: 'Looking forward to the dinner!' });
  check(msg.status === 201, 'customer messages confirmed vendor');
  const thread = await vendor.get(`/conversations/${confirmed.conversationId}/messages`);
  check(thread.body.messages.some((m: any) => m.body.includes('Looking forward')), 'vendor reads message');
  check((await other.get(`/conversations/${confirmed.conversationId}/messages`)).status === 404, 'non-participant cannot read conversation');

  // ── Delivery tracking & review ──
  check((await vendor.post(`/bookings/${bookingId}/updates`, { status: 'COMPLETED', note: 'skip' })).status === 409, 'invalid status transition rejected');
  check((await vendor.post(`/bookings/${bookingId}/updates`, { status: 'IN_PROGRESS', note: 'Kitchen setup started', expectedStatus: 'PAYMENT_PENDING' })).status === 409, 'stale update shows conflict');
  check((await vendor.post(`/bookings/${bookingId}/updates`, { status: 'IN_PROGRESS', note: 'Kitchen setup started', expectedStatus: 'CONFIRMED' })).status === 201, 'vendor marks in progress');
  check((await vendor.post(`/bookings/${bookingId}/updates`, { status: 'COMPLETED', note: 'Dinner served' })).status === 201, 'vendor marks completed');
  check((await customer.post(`/bookings/${bookingId}/review`, { rating: 5, comment: 'Wonderful food' })).status === 201, 'customer reviews completed service');
  check((await customer.post(`/bookings/${bookingId}/review`, { rating: 4 })).status === 409, 'duplicate review rejected');
  const vdetail = await anon.get(`/vendors/${myVendor.slug}`);
  check(Number(vdetail.body.vendor.ratingAvg) === 5, 'vendor rating aggregated');

  // ── Cancellation & refund ──
  const ev2 = await customer.post('/events', {
    title: 'E2E Cancel Test', eventType: 'Corporate', startAt: new Date(Date.now() + 40 * 86_400_000).toISOString(), address: '5 Residency Road', city: 'Bengaluru', guestCount: 50, budget: 100000, submit: true,
    services: [{ categoryId: catering.id, requirements: 'Lunch buffet for 50 guests' }],
  });
  const ws2 = await customer.get(`/events/${ev2.body.event.id}`);
  const req2 = ws2.body.event.requests[0];
  const coordEv2 = ev2.body.event.coordinatorId === ev.body.event.coordinatorId ? coord : other;
  await coordEv2.post(`/coordinator/requests/${req2.id}/invitations`, { vendorIds: [myVendor.id] });
  const inv2 = (await vendor.get('/vendor/invitations?status=PENDING')).body.invitations.find((i: any) => i.serviceRequest.id === req2.id);
  const q2 = await vendor.post('/vendor/quotations', {
    invitationId: inv2.id, scope: 'Lunch buffet for 50 guests', items: [{ description: 'Lunch per plate', quantity: 50, unitPrice: 500 }],
    validUntil: new Date(Date.now() + 5 * 86_400_000).toISOString(), advancePercent: 100, submit: true,
  });
  await coordEv2.post(`/quotations/${q2.body.quotation.id}/share`);
  const b2 = (await customer.post(`/quotations/${q2.body.quotation.id}/accept`)).body.booking;
  const pay2 = await customer.post(`/bookings/${b2.id}/payments`, { method: 'WALLET', idempotencyKey: crypto.randomUUID() });
  check(pay2.body.payment.kind === 'FULL', '100% advance is a full payment');
  await customer.post(`/payments/${pay2.body.payment.id}/sandbox`, { outcome: 'success' });
  const cancel = await customer.post(`/bookings/${b2.id}/cancel`, { reason: 'Plans changed' });
  check(cancel.status === 200 && cancel.body.booking.refundStatus === 'REQUESTED', 'paid booking cancelled with refund requested');
  const refund = await admin.post(`/admin/bookings/${b2.id}/refund`, { action: 'approve' });
  check(refund.status === 200 && refund.body.amount > 0, 'admin processes refund');
  check((await customer.get(`/bookings/${b2.id}`)).body.booking.refundStatus === 'COMPLETED', 'refund completed on booking');
  const evCancel = await customer.post(`/events/${ev2.body.event.id}/cancel`, { reason: 'No longer needed' });
  check(evCancel.status === 200, 'customer cancels event');

  // ── Lists, notifications, admin oversight ──
  check((await customer.get('/bookings?tab=past')).body.bookings.some((b: any) => b.id === bookingId), 'past tab lists completed booking');
  check(!(await customer.get('/bookings?tab=upcoming')).body.bookings.some((b: any) => b.id === bookingId), 'upcoming tab excludes completed booking');
  check((await customer.get('/bookings?tab=cancelled')).body.bookings.some((b: any) => b.id === b2.id), 'cancelled tab lists cancelled booking');
  check((await vendor.get('/notifications')).body.unreadCount > 0, 'vendor has notifications');
  check((await vendor.get('/vendor/dashboard')).body.kpis.completedServices === 1, 'vendor dashboard KPIs');
  check((await vendor.get('/vendor/analytics')).body.quotationsAccepted === 2, 'vendor analytics');
  check((await vendor.get('/vendor/financials')).body.summary.paymentsReceived > 0, 'vendor financial records');
  check((await coord.get('/coordinator/dashboard')).status === 200, 'coordinator dashboard');
  const dash = await admin.get('/admin/dashboard');
  check(dash.body.kpis.serviceBookings > 0 && dash.body.charts.monthly.length === 6, 'admin dashboard KPIs and charts');
  const users = await admin.get('/admin/users?q=Test%20Customer');
  check(users.body.users[0].email.includes('••••'), 'admin users list masks email');
  const reveal = await admin.get(`/admin/users/${users.body.users[0].id}/contact`);
  check(reveal.body.email === `cust${stamp}@test.dev`, 'admin reveals contact (audited)');
  check((await admin.get('/admin/audit-logs')).body.logs.some((l: any) => l.action === 'user.contact_revealed'), 'audit log records reveal');
  check((await admin.get('/admin/payments?status=REFUNDED')).body.payments.length > 0, 'admin payments filter');

  // ── Sessions ──
  const sess = await customer.get('/auth/sessions');
  check(sess.body.sessions.some((s: any) => s.current), 'session list shows current session');
  check((await customer.post('/auth/refresh')).status === 200, 'refresh token rotates');
  check((await customer.get('/auth/me')).status === 200, 'session valid after refresh');
  check((await customer.post('/auth/logout')).status === 200, 'logout');
  check((await customer.get('/auth/me')).status === 401, 'session revoked after logout');

  console.log(`\nAll ${passed} checks passed.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
