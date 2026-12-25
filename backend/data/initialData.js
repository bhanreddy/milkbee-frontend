// backend/data/initialData.js

const todayISO = () => {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
};

const plusDays = (d, n) => {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, day + n)).toISOString().slice(0, 10);
};

function seedPincodes(zones) {
  if (!zones.some(zone => zone.id === 'zone-jadcherla')) {
    for (const zone of zones) zone.pincodes = [];
    zones.unshift({ id: 'zone-jadcherla', name: 'Jadcherla', code: 'JD',
      center: { lat: 16.77, lng: 78.14 }, assignedDriverId: 'DRV-02', van: 'Van #02', pincodes: ['509301'] });
  }
  for (const zone of zones) zone.pincodes ??= [];
  return zones;
}

const getInitialData = () => {
  const today = todayISO();
  const tomorrow = plusDays(today, 1);
  const yesterday = plusDays(today, -1);

  return {
    version: 5,
    farmstead: {
      name: 'Sangareddy Vedic Estate Farmstead',
      location: 'Sangareddy Estate, Telangana',
      coordinates: { lat: 17.6190, lng: 78.0816 },
      hubName: 'Hyderabad Central Cold-Hub (Madhapur Depot)',
      hubCoordinates: { lat: 17.4475, lng: 78.3880 },
      chillerTempC: 3.8
    },
    zones: seedPincodes([
      { id: 'zone-jubilee', name: 'Jubilee Hills Zone', code: 'JH', center: { lat: 17.4325, lng: 78.4071 }, assignedDriverId: 'DRV-01', van: 'Van #04' },
      { id: 'zone-madhapur', name: 'Madhapur / Hitec City Zone', code: 'MD', center: { lat: 17.4483, lng: 78.3915 }, assignedDriverId: 'DRV-01', van: 'Van #04' },
      { id: 'zone-gachibowli', name: 'Gachibowli & Financial District', code: 'GB', center: { lat: 17.4350, lng: 78.3450 }, assignedDriverId: 'DRV-02', van: 'Van #02' },
      { id: 'zone-kondapur', name: 'Kondapur & Botanical Zone', code: 'KP', center: { lat: 17.4680, lng: 78.3600 }, assignedDriverId: 'DRV-02', van: 'Van #02' }
    ]),
    drivers: [
      { id: 'DRV-01', name: 'Ramesh Kumar', phone: '9848011223', van: 'Reefer Van #04', tempC: 3.9, active: true },
      { id: 'DRV-02', name: 'Suresh Varma', phone: '9848022334', van: 'Reefer Van #02', tempC: 4.1, active: true }
    ],
    products: {
      'a2-cow': {
        id: 'a2-cow',
        name: 'A2 Gir Cow Farm Milk',
        short: 'A2 Gir Cow',
        tagline: 'Single-Origin · Vedic Desi Cow · Raw & Cold',
        badge: 'Signature',
        price: 95,
        fat: '4.6%',
        snf: '8.9%',
        notes: 'Naturally sweet, rich golden creamline, easy on digestion. Pasture-grazed on Telangana estate.',
        img: 'https://images.unsplash.com/photo-1528750997573-59b89d56f4f7?auto=format&fit=crop&w=800&q=82'
      },
      'buffalo': {
        id: 'buffalo',
        name: 'Creamy Buffalo Farm Milk',
        short: 'Murrah Buffalo',
        tagline: '7.5% Natural Butterfat · Velvety Thick Malai',
        badge: 'Rich & Creamy',
        price: 90,
        fat: '7.5%',
        snf: '9.4%',
        notes: 'Exceptionally rich and creamy. Yields dense malai; ideal for South Indian filter coffee & artisanal curd.',
        img: 'https://images.unsplash.com/photo-1576186726580-a816e8b12896?auto=format&fit=crop&w=800&q=82'
      },
      'classic-cow': {
        id: 'classic-cow',
        name: 'Classic Farmstead Cow Milk',
        short: 'Classic Cow',
        tagline: 'Pasture-Fed · Light & Fresh · Daily Family Wellness',
        badge: 'Everyday Pure',
        price: 85,
        fat: '3.8%',
        snf: '8.5%',
        notes: 'Light, crisp and wholesome for morning tea, cereals, and children. Freshly chilled to 4°C.',
        img: 'https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=800&q=82'
      }
    },
    pantry: [
      {
        id: 'ghee',
        name: 'Vedic Bilona A2 Desi Cow Ghee',
        unit: '500 ml glass jar',
        price: 750,
        badge: 'Slow Churned',
        notes: 'Cultured curd A2 milk, slow cooked in earthen handi.',
        img: 'https://images.unsplash.com/photo-1541658016709-82535e94bc69?auto=format&fit=crop&w=600&q=80'
      },
      {
        id: 'paneer',
        name: 'Farm-Fresh Malai Paneer',
        unit: '200 g vacuum pack',
        price: 140,
        badge: 'Same-Day Made',
        notes: 'Crafted daily from morning whole milk. Pillowy soft, zero starch.',
        img: 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=600&q=80'
      },
      {
        id: 'curd',
        name: 'Artisanal Set Curd in Clay Handi',
        unit: '400 g earthen pot',
        price: 85,
        badge: 'Probiotic Rich',
        notes: 'Traditional natural culture, naturally thick set.',
        img: 'https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=600&q=80'
      },
      {
        id: 'honey',
        name: 'Raw Forest Wildflower Honey',
        unit: '300 g glass jar',
        price: 320,
        badge: 'Unprocessed',
        notes: 'Ethically harvested from Eastern Ghats wildflowers.',
        img: 'https://images.unsplash.com/photo-1587049352846-4a222e784d38?auto=format&fit=crop&w=600&q=80'
      }
    ],
    customer: {
      id: 'CUST-001',
      name: 'Aditi Sharma',
      phone: '9849012345',
      address: '18, Station Road',
      landmark: 'Near the station',
      city: 'Jadcherla',
      pincode: '509301',
      coordinates: { lat: 16.77, lng: 78.14 },
      zone: 'zone-jadcherla',
      deliverySlot: 'dawn', // dawn (5:30 - 7:00 AM) or morning (7:00 - 8:30 AM)
      bottlePref: 'glass', // glass or pouch
      silentDrop: true,
      instructions: 'Silent drop on porch crate. Do not ring bell before 07:00 AM.'
    },
    coinLedger: [
      { id: 'welcome', date: today, amount: 50, reason: 'Welcome bonus · Founding Member' },
      { id: 'bonus-1', date: plusDays(today, -2), amount: 15, reason: 'Consecutive 7-day morning ritual streak' }
    ],
    referralCode: 'DAWN50',
    referrals: [
      {
        id: 'REF-DEMO',
        name: 'Riya K. (Jubilee Hills)',
        firstQualifiedDate: today,
        rewardDates: [today],
        joined: plusDays(today, -3)
      }
    ],
    subscriptions: [
      {
        id: 'SUB-1001',
        owner: 'customer',
        product: 'a2-cow',
        plan: 'monthly',
        days: 30,
        quantity: 1.5,
        frequency: 'daily',
        startDate: tomorrow,
        total: 4275,
        status: 'active',
        name: 'Aditi Sharma',
        phone: '9849012345',
        address: 'Villa 18, Whispering Palms, Road No. 36, Jubilee Hills, Hyderabad 500033',
        landmark: 'Near KBR Park Gate 2',
        coordinates: { lat: 17.4325, lng: 78.4071 },
        zone: 'zone-jubilee',
        driverId: 'DRV-01',
        deliveryStates: {},
        createdAt: new Date().toISOString()
      },
      {
        id: 'SUB-1002',
        owner: 'demo',
        product: 'classic-cow',
        plan: 'monthly',
        days: 30,
        quantity: 1,
        frequency: 'daily',
        startDate: tomorrow,
        total: 2550,
        status: 'active',
        name: 'Dr. Arvind Rao',
        phone: '9849088776',
        address: 'Oakwood Manor, Flat 3B, Road No. 10, Banjara Hills, Hyderabad 500034',
        landmark: 'Opposite Taj Krishna entrance',
        coordinates: { lat: 17.4215, lng: 78.4312 },
        zone: 'zone-jubilee',
        driverId: 'DRV-01',
        deliveryStates: {},
        createdAt: new Date().toISOString()
      },
      {
        id: 'SUB-1003',
        owner: 'demo',
        product: 'buffalo',
        plan: 'weekly',
        days: 7,
        quantity: 2,
        frequency: 'daily',
        startDate: tomorrow,
        total: 1260,
        status: 'active',
        name: 'Priya & Vikram K.',
        phone: '9849123890',
        address: 'Lakeview Crest, Villa 4, Road No. 45, Jubilee Hills, Hyderabad 500033',
        landmark: 'Near Durgam Cheruvu Viewpoint',
        coordinates: { lat: 17.4382, lng: 78.3995 },
        zone: 'zone-jubilee',
        driverId: 'DRV-01',
        deliveryStates: {},
        createdAt: new Date().toISOString()
      },
      {
        id: 'SUB-1004',
        owner: 'demo',
        product: 'a2-cow',
        plan: 'monthly',
        days: 30,
        quantity: 1,
        frequency: 'daily',
        startDate: tomorrow,
        total: 2850,
        status: 'active',
        name: 'Rajesh Nambiar',
        phone: '9849554433',
        address: 'Orchid Towers, Flat 402, Hitec City Main Rd, Madhapur, Hyderabad 500081',
        landmark: 'Near Image Hospital',
        coordinates: { lat: 17.4483, lng: 78.3915 },
        zone: 'zone-madhapur',
        driverId: 'DRV-01',
        deliveryStates: {},
        createdAt: new Date().toISOString()
      },
      {
        id: 'SUB-1005',
        owner: 'demo',
        product: 'a2-cow',
        plan: 'monthly',
        days: 30,
        quantity: 1.5,
        frequency: 'daily',
        startDate: tomorrow,
        total: 4275,
        status: 'active',
        name: 'Sneha Reddy',
        phone: '9849221100',
        address: 'My Home Bhooja, Tower 3 Flat 1201, Knowledge City, Hyderabad 500081',
        landmark: 'Beside Inorbit Mall / Knowledge City',
        coordinates: { lat: 17.4435, lng: 78.3812 },
        zone: 'zone-madhapur',
        driverId: 'DRV-01',
        deliveryStates: {},
        createdAt: new Date().toISOString()
      },
      {
        id: 'SUB-1006',
        owner: 'demo',
        product: 'classic-cow',
        plan: 'weekly',
        days: 7,
        quantity: 1,
        frequency: 'daily',
        startDate: tomorrow,
        total: 595,
        status: 'active',
        name: 'Sunita Choudhary',
        phone: '9849332211',
        address: 'Jayabheri Silicon County, Flat 6B, Financial District, Hyderabad 500032',
        landmark: 'Beside Wipro Circle',
        coordinates: { lat: 17.4265, lng: 78.3421 },
        zone: 'zone-gachibowli',
        driverId: 'DRV-02',
        deliveryStates: {},
        createdAt: new Date().toISOString()
      },
      {
        id: 'SUB-1007',
        owner: 'demo',
        product: 'buffalo',
        plan: 'weekly',
        days: 7,
        quantity: 1.5,
        frequency: 'daily',
        startDate: tomorrow,
        total: 945,
        status: 'active',
        name: 'Vikram Mehta',
        phone: '9849182736',
        address: 'Garden Residency, Block A-204, Botanical Garden Rd, Kondapur, Hyderabad 500084',
        landmark: 'Near Botanical Garden main gate',
        coordinates: { lat: 17.4646, lng: 78.3582 },
        zone: 'zone-kondapur',
        driverId: 'DRV-02',
        deliveryStates: {},
        createdAt: new Date().toISOString()
      },
      {
        id: 'SUB-1008',
        owner: 'demo',
        product: 'a2-cow',
        plan: 'monthly',
        days: 30,
        quantity: 1,
        frequency: 'daily',
        startDate: tomorrow,
        total: 2850,
        status: 'active',
        name: 'Rahul & Divya Varma',
        phone: '9849776655',
        address: 'Aparna Sarovar Zenith, Tower F Flat 802, Nallagandla, Hyderabad 500019',
        landmark: 'Near Citizen Hospital',
        coordinates: { lat: 17.4789, lng: 78.3241 },
        zone: 'zone-kondapur',
        driverId: 'DRV-02',
        deliveryStates: {},
        createdAt: new Date().toISOString()
      }
    ],
    orders: [
      {
        id: 'COD-1001',
        owner: 'demo',
        product: 'buffalo',
        date: tomorrow,
        quantity: 2,
        total: 180,
        status: 'confirmed',
        codCollected: false,
        name: 'Karthik & Meera',
        phone: '9876543210',
        address: 'Palm Grove Villa 14, Old Mumbai Highway, Gachibowli, Hyderabad 500032',
        landmark: 'Near Gachibowli flyover',
        coordinates: { lat: 17.4401, lng: 78.3489 },
        zone: 'zone-gachibowli',
        driverId: 'DRV-02',
        notes: 'Cash on Delivery. Please collect ₹180 exact cash.',
        createdAt: new Date().toISOString()
      },
      {
        id: 'COD-1002',
        owner: 'demo',
        product: 'a2-cow',
        date: tomorrow,
        quantity: 1,
        total: 95,
        status: 'confirmed',
        codCollected: false,
        name: 'Ananya Deshmukh',
        phone: '9849667788',
        address: 'Green Meadows Villa 9, Raghavendra Colony, Kondapur, Hyderabad 500084',
        landmark: 'Near Heritage Fresh Supermarket',
        coordinates: { lat: 17.4712, lng: 78.3615 },
        zone: 'zone-kondapur',
        driverId: 'DRV-02',
        notes: 'COD ₹95. Please provide ₹5 change if ₹100 note provided.',
        createdAt: new Date().toISOString()
      },
      {
        id: 'COD-1003',
        owner: 'demo',
        product: 'classic-cow',
        date: tomorrow,
        quantity: 1,
        total: 85,
        status: 'confirmed',
        codCollected: false,
        name: 'Mahesh Iyer',
        phone: '9849443322',
        address: 'Plot 84, Alkapoor Township, Golden Temple Rd, Manikonda, Hyderabad 500089',
        landmark: 'Opposite Sri Chaitanya School',
        coordinates: { lat: 17.4019, lng: 78.3789 },
        zone: 'zone-jubilee',
        driverId: 'DRV-01',
        notes: 'Silent porch drop inside front gate rack. Collect ₹85 COD.',
        createdAt: new Date().toISOString()
      },
      {
        id: 'COD-1004',
        owner: 'demo',
        product: 'buffalo',
        date: tomorrow,
        quantity: 2,
        total: 180,
        status: 'confirmed',
        codCollected: false,
        name: 'Swati Nair',
        phone: '9849889900',
        address: 'Flat 301, Srinivasa Nilayam, KPHB Phase 3, Kukatpally, Hyderabad 500072',
        landmark: 'Near Remedies Hospital',
        coordinates: { lat: 17.4938, lng: 78.4018 },
        zone: 'zone-madhapur',
        driverId: 'DRV-01',
        notes: 'Cash on Delivery. Please collect ₹180 at door.',
        createdAt: new Date().toISOString()
      }
    ],
    labReport: {
      batchId: '#HYD-842',
      isSample: true,
      date: today,
      milkingTime: '04:15 AM',
      farmLocation: 'Sangareddy Estate Farmstead, Telangana',
      chillerTemp: '3.8°C',
      nablAccreditation: 'NABL-TC-8910',
      fssaiLicense: '#13621014000412',
      technologist: 'Dr. K. Ramanathan, Ph.D.',
      status: 'VERIFIED PURE',
      parameters: [
        { test: 'Fat (A2 Gir Cow Milk)', value: '4.65%', benchmark: 'Min 4.0%', result: 'Passed' },
        { test: 'Solids Not Fat (SNF)', value: '8.92%', benchmark: 'Min 8.5%', result: 'Passed' },
        { test: 'Added Water Dilution', value: '0.00%', benchmark: '0.00%', result: 'Negative (Pure)' },
        { test: 'Starch Adulteration', value: 'Negative', benchmark: 'Zero detected', result: 'Passed' },
        { test: 'Detergent & Urea Screen', value: 'Negative', benchmark: 'Zero detected', result: 'Passed' },
        { test: 'Formalin & Preservatives', value: 'Negative', benchmark: 'Zero detected', result: 'Passed' },
        { test: 'MBRT (Methylene Blue Test)', value: '> 5.5 Hours', benchmark: 'Grade A (> 5.0 hrs)', result: 'Superior' },
        { test: 'Somatic Cell Count', value: '< 150,000 / ml', benchmark: '< 400,000 / ml', result: 'Excellent' }
      ]
    },
    heroCards: [
      {
        id: 'hero-milk',
        tag: 'FARM FRESH',
        tagIcon: 'water',
        title: 'Milk for\ntomorrow',
        detail: 'Cash on one-time orders',
        badgeBg: 'rgba(72, 202, 228, 0.18)',
        badgeColor: '#90E0EF',
        bg: '#0F2238',
        accent: '#48CAE4',
        photoBg: '#7A6448',
        image: '/assets/morning-milk.jpg',
        productId: 'a2-cow',
        productType: 'milk',
        productName: 'A2 Gir Cow Farm Milk',
        price: 95,
        unit: '1 Litre Glass Bottle',
        description: 'Single-origin Vedic A2 Gir Cow Milk, bottled fresh within two hours of dawn milking. Pasture-grazed on Telangana estate with natural golden creamline. Raw, non-homogenized, chilled to 4°C. Boil before drinking.'
      },
      {
        id: 'hero-honey',
        tag: '100% PURE & RAW',
        tagIcon: 'sparkles',
        title: 'Wild forest\nhoney',
        detail: 'Unfiltered golden apiary nectar',
        badgeBg: 'rgba(255, 183, 3, 0.22)',
        badgeColor: '#FFD166',
        bg: '#281508',
        accent: '#FFB703',
        photoBg: '#543212',
        image: '/assets/market-honey.jpg',
        productId: 'honey',
        productType: 'pantry',
        productName: 'Raw Forest Wildflower Honey',
        price: 320,
        unit: '300 g Glass Jar',
        description: 'Ethically harvested from pristine Eastern Ghats wildflower apiaries. Unfiltered, unheated, and loaded with natural beneficial enzymes and wild pollen notes. A gentle, caramel-floral sweetness.'
      },
      {
        id: 'hero-ghee',
        tag: 'BILONA CHURNED',
        tagIcon: 'flame',
        title: 'Golden A2\ncurd ghee',
        detail: 'Simmered slow in clay vats',
        badgeBg: 'rgba(251, 133, 0, 0.22)',
        badgeColor: '#FFBA08',
        bg: '#261604',
        accent: '#FB8500',
        photoBg: '#593D0E',
        image: '/assets/market-ghee.jpg',
        productId: 'ghee',
        productType: 'pantry',
        productName: 'Vedic Bilona A2 Desi Cow Ghee',
        price: 750,
        unit: '500 ml Glass Jar',
        description: 'Crafted following ancient Vedic bilona traditions: cultured whole A2 cow curd is churned with wooden bilona, and the extracted makkhan is slowly simmered in clay handis on low heat into granular golden nectar.'
      },
      {
        id: 'hero-paneer',
        tag: 'HANDCRAFTED DAILY',
        tagIcon: 'leaf',
        title: 'Fresh farm\nmalai paneer',
        detail: 'Melt-in-mouth morning batch',
        badgeBg: 'rgba(82, 183, 136, 0.22)',
        badgeColor: '#A7E8BD',
        bg: '#0E261B',
        accent: '#52B788',
        photoBg: '#19422F',
        image: '/assets/market-paneer.jpg',
        productId: 'paneer',
        productType: 'pantry',
        productName: 'Farm-Fresh Malai Paneer',
        price: 140,
        unit: '200 g Vacuum Pack',
        description: 'Artisanal malai paneer crafted fresh each morning from whole cow milk. Zero starch, zero chemical coagulants, zero preservatives. Ultra-soft, velvety texture that soaks in rich curries effortlessly.'
      }
    ]
  };
};

module.exports = { seedPincodes, getInitialData, todayISO, plusDays };
