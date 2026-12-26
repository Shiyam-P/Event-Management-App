import { PrismaClient, PricingBasis } from '@prisma/client';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

const prisma = new PrismaClient();

const IMG = {
  hero: '/images/hero.jpg',
  catering: '/images/catering.jpg',
  decor: '/images/decor.jpg',
  photo: '/images/photography.jpg',
  venue: '/images/venue.jpg',
  sound: '/images/sound.jpg',
  transport: '/images/transport.jpg',
  florist: '/images/florist.jpg',
};

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ref = (prefix: string, len = 10) =>
  `${prefix}-${Array.from(crypto.randomBytes(len), (b) => ALPHABET[b % ALPHABET.length]).join('')}`;
const days = (n: number) => new Date(Date.now() + n * 86_400_000);

const categories = [
  { name: 'Food Catering', slug: 'food-catering', icon: 'restaurant', description: 'Custom menus, live counters, and verified guest capacity.' },
  { name: 'Decoration', slug: 'decoration', icon: 'celebration', description: 'Themes, stage decoration, floral setups, and seating.' },
  { name: 'Photography', slug: 'photography', icon: 'photo_camera', description: 'Candid coverage, videography teams, and curated albums.' },
  { name: 'Venue', slug: 'venue', icon: 'location_city', description: 'Banquet halls, lawns, and private celebration spaces.' },
  { name: 'Sound & Lighting', slug: 'sound-and-lighting', icon: 'speaker', description: 'Stage acoustics, ambient uplighting, and AV support.' },
  { name: 'Transportation', slug: 'transportation', icon: 'directions_car', description: 'Guest shuttles, logistics fleets, and scheduled transfers.' },
];

interface VendorSeed {
  email: string;
  owner: string;
  businessName: string;
  slug: string;
  tagline: string;
  description: string;
  city: string;
  serviceAreas: string[];
  cover: string | null;
  categories: string[];
  maxGuestCapacity?: number;
  featured?: boolean;
  status?: 'APPROVED' | 'PENDING';
  packages: { category: string; name: string; description: string; price: number; basis: PricingBasis; minGuests?: number; maxGuests?: number; inclusions: string[]; exclusions: string[]; highlights: string[] }[];
}

const vendors: VendorSeed[] = [
  {
    email: 'saffron@eventhub.dev',
    owner: 'Ananya Rao',
    businessName: 'Saffron & Hearth Catering',
    slug: 'saffron-and-hearth-catering',
    tagline: 'Regional South Indian and fusion menus for weddings and corporate events',
    description:
      'Saffron & Hearth has served weddings, receptions and corporate galas across Karnataka for over a decade. Our chefs build custom menus with live counters, regional specialities and dietary-specific options, backed by a trained service staff.',
    city: 'Bengaluru',
    serviceAreas: ['Bengaluru', 'Mysuru'],
    cover: IMG.catering,
    categories: ['food-catering'],
    maxGuestCapacity: 800,
    featured: true,
    packages: [
      {
        category: 'food-catering',
        name: 'Classic Vegetarian Buffet',
        description: 'Three-course vegetarian buffet with welcome drinks and dessert counter.',
        price: 850,
        basis: 'PER_PLATE',
        minGuests: 100,
        maxGuests: 800,
        inclusions: ['Welcome drink', '2 starters', '6 main course items', '2 desserts', 'Service staff'],
        exclusions: ['Venue charges', 'Alcoholic beverages'],
        highlights: ['Menu: Paneer tikka, Bisi bele bath, Ghee rice, Gulab jamun'],
      },
      {
        category: 'food-catering',
        name: 'Royal Wedding Feast',
        description: 'Premium multi-cuisine spread with live dosa and chaat counters.',
        price: 1450,
        basis: 'PER_PLATE',
        minGuests: 200,
        maxGuests: 800,
        inclusions: ['3 live counters', '4 starters', '10 main course items', '4 desserts', 'Banana-leaf service option'],
        exclusions: ['Venue charges', 'Crockery upgrades'],
        highlights: ['Live dosa, chaat and jalebi counters'],
      },
    ],
  },
  {
    email: 'marigold@eventhub.dev',
    owner: 'Rohan Mehta',
    businessName: 'Marigold & Timber Decor',
    slug: 'marigold-and-timber-decor',
    tagline: 'Stage, floral and thematic decoration with in-house fabrication',
    description:
      'Marigold & Timber designs and builds stage sets, mandaps, floral installations and lighting-integrated decor. Our in-house carpentry and floral teams handle setup and teardown end to end.',
    city: 'Mumbai',
    serviceAreas: ['Mumbai', 'Pune'],
    cover: IMG.decor,
    categories: ['decoration'],
    featured: true,
    packages: [
      {
        category: 'decoration',
        name: 'Signature Stage & Floral',
        description: 'Themed stage, entrance arch, and floral centrepieces for up to 40 tables.',
        price: 65000,
        basis: 'PER_EVENT',
        inclusions: ['Stage backdrop', 'Entrance arch', 'Floral centrepieces', 'Setup and teardown'],
        exclusions: ['Venue permissions', 'Power backup'],
        highlights: ['Themes: Royal marigold, Pastel garden, Rustic timber'],
      },
      {
        category: 'decoration',
        name: 'Grand Mandap Design',
        description: 'Custom-fabricated mandap with fresh floral drapes and aisle decor.',
        price: 140000,
        basis: 'PER_EVENT',
        inclusions: ['Custom mandap', 'Aisle decor', 'Fresh flowers', 'Ambient lighting'],
        exclusions: ['Venue permissions'],
        highlights: ['Fabricated in-house, 3D preview before booking'],
      },
    ],
  },
  {
    email: 'aurelia@eventhub.dev',
    owner: 'Kabir Singh',
    businessName: 'Aurelia Frame Studio',
    slug: 'aurelia-frame-studio',
    tagline: 'Candid photography and cinematic films',
    description:
      'Aurelia Frame Studio is a team of candid photographers and filmmakers covering weddings, milestone celebrations and corporate events across North India. Every booking includes a curated online gallery.',
    city: 'Delhi',
    serviceAreas: ['Delhi NCR', 'Delhi', 'Jaipur'],
    cover: IMG.photo,
    categories: ['photography'],
    featured: true,
    packages: [
      {
        category: 'photography',
        name: 'Full-Day Candid Coverage',
        description: 'Two candid photographers for up to 10 hours with an edited online gallery.',
        price: 48000,
        basis: 'PER_DAY',
        inclusions: ['2 photographers', '400+ edited photos', 'Online gallery', 'Delivery in 21 days'],
        exclusions: ['Travel outside city', 'Printed albums'],
        highlights: ['Same-day highlight reel available as add-on'],
      },
      {
        category: 'photography',
        name: 'Cinematic Film + Photo',
        description: 'Photo and video team with a 5-minute cinematic film and full-length edit.',
        price: 95000,
        basis: 'PER_DAY',
        inclusions: ['2 photographers', '2 videographers', 'Cinematic film', 'Drone coverage'],
        exclusions: ['Travel outside city'],
        highlights: ['Drone coverage subject to venue permissions'],
      },
    ],
  },
  {
    email: 'lantern@eventhub.dev',
    owner: 'Meera Iyer',
    businessName: 'Lantern Grove Lawns',
    slug: 'lantern-grove-lawns',
    tagline: 'Open-air lawns and a 500-seat banquet hall',
    description:
      'Lantern Grove offers a landscaped open-air lawn with warm lantern lighting and an air-conditioned banquet hall, with parking for 200 cars and bridal suites.',
    city: 'Bengaluru',
    serviceAreas: ['Bengaluru'],
    cover: IMG.venue,
    categories: ['venue'],
    maxGuestCapacity: 1200,
    packages: [
      {
        category: 'venue',
        name: 'Evening Lawn Package',
        description: 'Lawn rental from 5 PM to midnight with basic lighting and furniture.',
        price: 180000,
        basis: 'PER_EVENT',
        minGuests: 150,
        maxGuests: 1200,
        inclusions: ['Lawn access 5 PM – 12 AM', 'Basic lighting', 'Furniture for 500', 'Parking'],
        exclusions: ['Catering', 'Decoration'],
        highlights: ['Bridal suite included'],
      },
    ],
  },
  {
    email: 'resonance@eventhub.dev',
    owner: 'Arjun Nair',
    businessName: 'Resonance Sound & Light',
    slug: 'resonance-sound-and-light',
    tagline: 'Concert-grade sound, stage lighting and AV',
    description:
      'Resonance provides line-array sound systems, intelligent lighting, LED walls and technicians for weddings, concerts and conferences.',
    city: 'Mumbai',
    serviceAreas: ['Mumbai', 'Pune', 'Goa'],
    cover: IMG.sound,
    categories: ['sound-and-lighting'],
    packages: [
      {
        category: 'sound-and-lighting',
        name: 'Sangeet Sound & Light',
        description: 'Sound system for 500 guests, DJ console, and moving-head lighting.',
        price: 55000,
        basis: 'PER_EVENT',
        inclusions: ['Line-array speakers', 'DJ console', '8 moving heads', '2 technicians'],
        exclusions: ['DJ artist fee', 'Generator'],
        highlights: ['LED wall available as add-on'],
      },
    ],
  },
  {
    email: 'swiftmove@eventhub.dev',
    owner: 'Farah Khan',
    businessName: 'SwiftMove Guest Transfers',
    slug: 'swiftmove-guest-transfers',
    tagline: 'Guest shuttles and airport transfers',
    description: 'Chauffeured sedans, tempo travellers and coaches for guest logistics, with a dedicated transport coordinator on the day.',
    city: 'Delhi',
    serviceAreas: ['Delhi NCR', 'Delhi', 'Jaipur', 'Agra'],
    cover: IMG.transport,
    categories: ['transportation'],
    packages: [
      {
        category: 'transportation',
        name: 'Guest Shuttle Day Package',
        description: 'Two 26-seater coaches on loop between hotel and venue for 12 hours.',
        price: 32000,
        basis: 'PER_DAY',
        inclusions: ['2 coaches', 'Drivers', 'Fuel', 'On-site transport coordinator'],
        exclusions: ['Tolls and parking', 'Interstate permits'],
        highlights: ['Airport pickups available'],
      },
    ],
  },
  {
    email: 'pending@eventhub.dev',
    owner: 'Vikram Das',
    businessName: 'Blossom Petal Florists',
    slug: 'blossom-petal-florists',
    tagline: 'Fresh floral styling',
    description: 'Boutique florist focusing on fresh, seasonal floral styling for intimate events and home ceremonies.',
    city: 'Pune',
    serviceAreas: ['Pune'],
    cover: IMG.florist,
    categories: ['decoration'],
    status: 'PENDING',
    packages: [
      {
        category: 'decoration',
        name: 'Intimate Floral Styling',
        description: 'Floral styling for home ceremonies up to 50 guests.',
        price: 25000,
        basis: 'PER_EVENT',
        inclusions: ['Entrance garlands', 'Pooja area styling', 'Table florals'],
        exclusions: ['Stage fabrication'],
        highlights: [],
      },
    ],
  },
];

async function main() {
  console.log('Seeding EventHub...');
  const passwordHash = await bcrypt.hash('Password@123', 12);

  await prisma.platformSettings.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });

  const catMap = new Map<string, string>();
  for (const [i, c] of categories.entries()) {
    const row = await prisma.category.upsert({ where: { slug: c.slug }, update: {}, create: { ...c, sortOrder: i } });
    catMap.set(c.slug, row.id);
  }

  const upsertUser = (email: string, fullName: string, role: 'CUSTOMER' | 'VENDOR' | 'COORDINATOR' | 'ADMIN', phone: string) =>
    prisma.user.upsert({ where: { email }, update: {}, create: { email, fullName, role, phone, passwordHash } });

  await upsertUser('admin@eventhub.dev', 'Platform Admin', 'ADMIN', '+91 9000000001');
  const coordinator = await upsertUser('coordinator@eventhub.dev', 'Priya Sharma', 'COORDINATOR', '+91 9000000002');
  await upsertUser('coordinator2@eventhub.dev', 'Daniel Fernandes', 'COORDINATOR', '+91 9000000003');
  const customer = await upsertUser('customer@eventhub.dev', 'Aisha Kapoor', 'CUSTOMER', '+91 9876543210');
  await upsertUser('customer2@eventhub.dev', 'Rahul Verma', 'CUSTOMER', '+91 9876501234');

  const vendorIds = new Map<string, { id: string; userId: string; packages: { id: string; price: number }[] }>();
  for (const v of vendors) {
    const user = await upsertUser(v.email, v.owner, 'VENDOR', '+91 98' + String(Math.floor(10000000 + Math.random() * 89999999)));
    const existing = await prisma.vendorProfile.findUnique({ where: { userId: user.id }, include: { packages: true } });
    if (existing) {
      vendorIds.set(v.slug, { id: existing.id, userId: user.id, packages: existing.packages.map((p) => ({ id: p.id, price: Number(p.price) })) });
      continue;
    }
    const approved = (v.status ?? 'APPROVED') === 'APPROVED';
    const cheapest = [...v.packages].sort((a, b) => a.price - b.price)[0];
    const profile = await prisma.vendorProfile.create({
      data: {
        userId: user.id,
        businessName: v.businessName,
        slug: v.slug,
        tagline: v.tagline,
        description: v.description,
        city: v.city,
        serviceAreas: v.serviceAreas,
        coverImageUrl: v.cover,
        portfolioUrls: v.cover ? [v.cover] : [],
        businessPhone: user.phone,
        yearsInBusiness: 6,
        maxGuestCapacity: v.maxGuestCapacity ?? null,
        dailyCapacity: 2,
        registrationNumber: `REG-${v.slug.slice(0, 6).toUpperCase()}-2019`,
        taxId: '29ABCDE1234F1Z5',
        serviceTerms: 'Final scope, pricing and schedule are confirmed in the accepted quotation.',
        cancellationPolicy: 'Cancellation and refund eligibility follow the terms stated in the accepted quotation.',
        setupRequirements: 'Venue access at least 4 hours before the event start time and a dedicated power supply.',
        verificationStatus: approved ? 'APPROVED' : 'PENDING',
        submittedAt: days(-40),
        approvedAt: approved ? days(-35) : null,
        isFeatured: !!v.featured,
        startingPrice: cheapest.price,
        startingPriceBasis: cheapest.basis,
        categories: { connect: v.categories.map((slug) => ({ id: catMap.get(slug)! })) },
      },
    });
    const pkgs = [];
    for (const p of v.packages) {
      const pkg = await prisma.servicePackage.create({
        data: {
          vendorId: profile.id,
          categoryId: catMap.get(p.category)!,
          name: p.name,
          description: p.description,
          price: p.price,
          pricingBasis: p.basis,
          minGuests: p.minGuests,
          maxGuests: p.maxGuests,
          inclusions: p.inclusions,
          exclusions: p.exclusions,
          highlights: p.highlights,
          imageUrl: v.cover,
        },
      });
      pkgs.push({ id: pkg.id, price: p.price });
    }
    vendorIds.set(v.slug, { id: profile.id, userId: user.id, packages: pkgs });
  }

  // ── Sample customer event with a full lifecycle ──
  const hasEvent = await prisma.event.findFirst({ where: { customerId: customer.id } });
  if (!hasEvent) {
    const saffron = vendorIds.get('saffron-and-hearth-catering')!;
    const lantern = vendorIds.get('lantern-grove-lawns')!;
    const marigold = vendorIds.get('marigold-and-timber-decor')!;
    const eventDate = days(45);
    eventDate.setUTCHours(13, 0, 0, 0);

    const event = await prisma.event.create({
      data: {
        customerId: customer.id,
        coordinatorId: coordinator.id,
        title: 'Aisha & Kabir Wedding Reception',
        eventType: 'Wedding Reception',
        description: 'Evening reception with dinner, stage decor and photography.',
        startAt: eventDate,
        endAt: new Date(eventDate.getTime() + 6 * 3_600_000),
        venueName: 'Lantern Grove Lawns',
        address: '14 Lake View Road, Whitefield',
        city: 'Bengaluru',
        guestCount: 350,
        budget: 1200000,
        status: 'PLANNING',
        submittedAt: days(-10),
      },
    });

    const catering = await prisma.serviceRequest.create({
      data: { eventId: event.id, categoryId: catMap.get('food-catering')!, requirements: 'Vegetarian buffet for 350 guests with one live counter and Jain options.', budgetAllocation: 450000, guestCount: 350, status: 'QUOTED' },
    });
    const decor = await prisma.serviceRequest.create({
      data: { eventId: event.id, categoryId: catMap.get('decoration')!, requirements: 'Pastel floral stage, entrance arch and table centrepieces for 35 tables.', budgetAllocation: 150000, status: 'ASSIGNED' },
    });
    await prisma.serviceRequest.create({
      data: { eventId: event.id, categoryId: catMap.get('photography')!, requirements: 'Candid photography for 6 hours, edited gallery within 3 weeks.', budgetAllocation: 80000, status: 'REQUESTED' },
    });

    const inv1 = await prisma.invitation.create({ data: { serviceRequestId: catering.id, vendorId: saffron.id, invitedById: coordinator.id, status: 'QUOTED', respondedAt: days(-6) } });
    await prisma.invitation.create({ data: { serviceRequestId: decor.id, vendorId: marigold.id, invitedById: coordinator.id } });

    const items = [
      { description: 'Classic Vegetarian Buffet (per plate)', quantity: 350, unitPrice: 850 },
      { description: 'Live dosa counter', quantity: 1, unitPrice: 18000 },
      { description: 'Jain menu adaptation', quantity: 1, unitPrice: 6000 },
    ];
    await prisma.quotation.create({
      data: {
        reference: ref('QT', 8),
        serviceRequestId: catering.id,
        vendorId: saffron.id,
        invitationId: inv1.id,
        packageId: saffron.packages[0].id,
        status: 'SHARED',
        scope: 'Vegetarian buffet dinner for 350 guests including one live dosa counter, Jain options and 20 service staff.',
        items,
        amount: items.reduce((s, i) => s + i.quantity * i.unitPrice, 0),
        guestCapacity: 400,
        inclusions: ['Service staff', 'Crockery and cutlery', 'Buffet setup'],
        exclusions: ['Venue charges', 'Alcoholic beverages'],
        validUntil: days(14),
        advancePercent: 30,
        paymentSchedule: '30% advance to confirm, balance 7 days before the event.',
        cancellationTerms: 'Cancellations more than 21 days before the event are eligible for a refund of the advance less processing costs.',
        submittedAt: days(-6),
        sharedAt: days(-5),
      },
    });

    // Confirmed venue booking with an advance payment
    const venueReq = await prisma.serviceRequest.create({
      data: { eventId: event.id, categoryId: catMap.get('venue')!, requirements: 'Evening lawn for 350 guests with parking.', budgetAllocation: 200000, status: 'ACCEPTED' },
    });
    const venueInv = await prisma.invitation.create({ data: { serviceRequestId: venueReq.id, vendorId: lantern.id, invitedById: coordinator.id, status: 'QUOTED', respondedAt: days(-9) } });
    const venueItems = [{ description: 'Evening Lawn Package', quantity: 1, unitPrice: 180000 }];
    const venueQuote = await prisma.quotation.create({
      data: {
        reference: ref('QT', 8),
        serviceRequestId: venueReq.id,
        vendorId: lantern.id,
        invitationId: venueInv.id,
        packageId: lantern.packages[0].id,
        status: 'ACCEPTED',
        scope: 'Exclusive lawn access from 5 PM to midnight with basic lighting, furniture for 500 and parking.',
        items: venueItems,
        amount: 180000,
        guestCapacity: 1200,
        inclusions: ['Lawn access', 'Basic lighting', 'Furniture', 'Parking'],
        exclusions: ['Catering', 'Decoration'],
        validUntil: days(10),
        advancePercent: 50,
        paymentSchedule: '50% advance, balance on event day.',
        cancellationTerms: 'Advance is refundable if cancelled 30+ days before the event.',
        submittedAt: days(-9),
        sharedAt: days(-8),
      },
    });
    const servicePrice = 180000;
    const platformFee = 9000;
    const taxAmount = Math.round((servicePrice + platformFee) * 0.18 * 100) / 100;
    const total = servicePrice + platformFee + taxAmount;
    const advance = Math.round(total * 0.5 * 100) / 100;
    const booking = await prisma.booking.create({
      data: {
        reference: ref('EH'),
        eventId: event.id,
        serviceRequestId: venueReq.id,
        quotationId: venueQuote.id,
        customerId: customer.id,
        vendorId: lantern.id,
        status: 'CONFIRMED',
        serviceDate: eventDate,
        servicePrice,
        platformFee,
        taxAmount,
        totalAmount: total,
        advanceAmount: advance,
        amountPaid: advance,
        confirmedAt: days(-7),
      },
    });
    await prisma.payment.create({
      data: {
        transactionRef: ref('TXN', 12),
        bookingId: booking.id,
        userId: customer.id,
        amount: advance,
        method: 'UPI',
        kind: 'ADVANCE',
        status: 'SUCCESSFUL',
        idempotencyKey: crypto.randomUUID(),
        providerRef: ref('SBX', 12),
        processedAt: days(-7),
      },
    });
    await prisma.bookingUpdate.create({ data: { bookingId: booking.id, authorId: customer.id, status: 'CONFIRMED', note: 'Payment verified. Service booking confirmed.' } });
    await prisma.event.update({ where: { id: event.id }, data: { status: 'PARTIALLY_CONFIRMED' } });

    const eventConvo = await prisma.conversation.create({
      data: {
        type: 'EVENT',
        title: `${event.title} — Planning`,
        eventId: event.id,
        participants: { create: [{ userId: customer.id }, { userId: coordinator.id }] },
      },
    });
    await prisma.message.createMany({
      data: [
        { conversationId: eventConvo.id, senderId: coordinator.id, body: 'Hi Aisha, I am your Platform Coordinator. I have invited caterers and decorators for your reception.' },
        { conversationId: eventConvo.id, senderId: customer.id, body: 'Thank you Priya! Please prioritise vendors with Jain menu experience.' },
      ],
    });
    await prisma.conversation.create({
      data: {
        type: 'BOOKING',
        title: `Venue · ${event.title} — Lantern Grove Lawns`,
        bookingId: booking.id,
        participants: { create: [{ userId: customer.id }, { userId: lantern.userId }] },
      },
    });
    await prisma.conversation.create({
      data: {
        type: 'SERVICE_REQUEST',
        title: `Food Catering · ${event.title} — Saffron & Hearth Catering`,
        serviceRequestId: catering.id,
        participants: { create: [{ userId: coordinator.id }, { userId: saffron.userId }] },
      },
    });
    await prisma.conversation.create({
      data: {
        type: 'SERVICE_REQUEST',
        title: `Decoration · ${event.title} — Marigold & Timber Decor`,
        serviceRequestId: decor.id,
        participants: { create: [{ userId: coordinator.id }, { userId: marigold.userId }] },
      },
    });

    await prisma.notification.createMany({
      data: [
        { userId: customer.id, type: 'QUOTATION_RECEIVED', title: 'New quotation to review', body: 'Saffron & Hearth Catering sent a Food Catering quotation.', link: `/customer/requests/${catering.id}/quotations` },
        { userId: customer.id, type: 'BOOKING_CONFIRMED', title: 'Service booking confirmed', body: `Booking ${booking.reference} with Lantern Grove Lawns is confirmed.`, link: `/customer/bookings/${booking.id}` },
        { userId: marigold.userId, type: 'INVITATION_RECEIVED', title: 'New service invitation', body: 'You are invited to quote for Decoration — Bengaluru.', link: '/vendor/invitations' },
      ],
    });
  }

  console.log('Seed complete. Demo password for all accounts: Password@123');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
