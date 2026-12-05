/**
 * Starter destination catalogue (India-focused MVP).
 * Budgets are rough per-person per-day ESTIMATES in INR for a solo traveller
 * (stay + food + local transport), not live prices. No opening hours, ticket
 * prices or availability are stored. Admins can edit everything later.
 * Images are added separately once each URL has been verified (Phase 7).
 */
export interface CategorySeed {
  name: string;
  slug: string;
  description: string;
  icon: string; // lucide-react icon name
}

export const categories: CategorySeed[] = [
  { name: 'Mountains', slug: 'mountains', description: 'Hill towns, valleys and high-altitude escapes.', icon: 'Mountain' },
  { name: 'Beaches', slug: 'beaches', description: 'Coastlines, sunsets and slow seaside days.', icon: 'Waves' },
  { name: 'Nature', slug: 'nature', description: 'Forests, plantations, lakes and green landscapes.', icon: 'Trees' },
  { name: 'Adventure', slug: 'adventure', description: 'Treks, rafting and outdoor thrills.', icon: 'Tent' },
  { name: 'Cafes', slug: 'cafes', description: 'Laid-back cafe culture and great places to sit and write.', icon: 'Coffee' },
  { name: 'Historical', slug: 'historical', description: 'Forts, ruins, palaces and centuries of stories.', icon: 'Landmark' },
  { name: 'Cultural', slug: 'cultural', description: 'Living traditions, festivals, crafts and spirituality.', icon: 'Sparkles' },
  { name: 'Peaceful', slug: 'peaceful', description: 'Quiet places to slow down and recharge.', icon: 'Leaf' },
  { name: 'City', slug: 'city', description: 'Urban energy, food streets and neighbourhood walks.', icon: 'Building2' },
];

export interface DestinationSeed {
  name: string;
  slug: string;
  city: string;
  state: string;
  country: string;
  short_description: string;
  description: string;
  budget_level: 'budget' | 'moderate' | 'premium' | 'luxury';
  est_daily_budget_min: number;
  est_daily_budget_max: number;
  best_time_to_visit: string;
  attractions: string[];
  activities: string[];
  food_recommendations: string[];
  travel_tips: string[];
  personalities: string[];
  interests: string[];
  travel_styles: string[];
  categories: string[]; // category slugs
}

export const destinations: DestinationSeed[] = [
  {
    name: 'Udaipur',
    slug: 'udaipur',
    city: 'Udaipur',
    state: 'Rajasthan',
    country: 'India',
    short_description: 'The City of Lakes — palaces, rooftop cafes and golden sunsets over Lake Pichola.',
    description:
      'Udaipur is one of the gentlest introductions to solo travel in Rajasthan. Its old city wraps around Lake Pichola, with whitewashed havelis, ghats and rooftop cafes facing the City Palace. Days are easy to pace: palace and museum visits in the morning, lanes and craft shops in the afternoon, and sunset by the water.',
    budget_level: 'moderate',
    est_daily_budget_min: 1800,
    est_daily_budget_max: 4500,
    best_time_to_visit: 'October to March (pleasant days, cool evenings)',
    attractions: ['City Palace', 'Lake Pichola', 'Jag Mandir', 'Bagore Ki Haveli', 'Saheliyon Ki Bari', 'Sajjangarh (Monsoon) Palace', 'Fateh Sagar Lake'],
    activities: ['Sunset boat ride on Lake Pichola', 'Evening folk dance show at Bagore Ki Haveli', 'Old city heritage walk', 'Miniature painting workshop', 'Rooftop cafe hopping at Lal Ghat'],
    food_recommendations: ['Dal baati churma', 'Gatte ki sabzi', 'Mirchi vada', 'Rooftop thali with lake views', 'Kachori breakfasts in the old city'],
    travel_tips: ['Stay near Lal Ghat or Gangaur Ghat to walk most places', 'Carry a scarf for temple visits', 'Agree on auto fares before the ride', 'Book sunset boat rides a little early in peak season'],
    personalities: ['peaceful_explorer', 'luxury_flyer', 'social_traveler'],
    interests: ['photography', 'cafes', 'history', 'culture', 'architecture'],
    travel_styles: ['peaceful', 'cultural', 'romantic', 'slow'],
    categories: ['historical', 'cultural', 'cafes', 'peaceful'],
  },
  {
    name: 'Rishikesh',
    slug: 'rishikesh',
    city: 'Rishikesh',
    state: 'Uttarakhand',
    country: 'India',
    short_description: 'Yoga capital on the Ganga — riverside cafes, ashrams and white-water rafting.',
    description:
      'Rishikesh sits where the Ganga leaves the Himalayan foothills. It balances calm and adventure unusually well: morning yoga and meditation, riverside cafes full of fellow travellers, and rafting, cliff walks and short treks when you want a rush. The Ganga aarti in the evening is a beautiful, shared moment for solo visitors.',
    budget_level: 'budget',
    est_daily_budget_min: 1200,
    est_daily_budget_max: 3500,
    best_time_to_visit: 'September to November and February to May (rafting season)',
    attractions: ['Laxman Jhula area', 'Ram Jhula', 'Triveni Ghat', 'Parmarth Niketan', 'Beatles Ashram (Chaurasi Kutia)', 'Neer Garh Waterfall'],
    activities: ['White-water rafting', 'Drop-in yoga classes', 'Evening Ganga aarti', 'Short trek to Neer Garh Waterfall', 'Sunrise at Kunjapuri Temple'],
    food_recommendations: ['Riverside cafe breakfasts', 'Ayurvedic thali', 'Aloo puri at local dhabas', 'Fresh fruit lassi'],
    travel_tips: ['Rishikesh is strictly vegetarian and alcohol-free', 'Rafting runs only in season — check with licensed operators', 'Tapovan is popular with solo travellers and has many hostels', 'Respect ghat etiquette during aarti'],
    personalities: ['peaceful_explorer', 'adventure_seeker', 'social_traveler'],
    interests: ['yoga', 'adventure', 'spirituality', 'cafes', 'nature'],
    travel_styles: ['adventure', 'spiritual', 'peaceful', 'backpacking'],
    categories: ['adventure', 'mountains', 'cultural', 'peaceful'],
  },
  {
    name: 'Pondicherry',
    slug: 'pondicherry',
    city: 'Puducherry',
    state: 'Puducherry',
    country: 'India',
    short_description: 'French Quarter lanes, seaside promenades and some of South India’s best cafes.',
    description:
      'Pondicherry blends French colonial streets, Tamil neighbourhoods and a long seaside promenade. It is walkable, relaxed and full of bakeries and cafes, which makes it ideal for slow solo days. Auroville, a short ride away, adds a quieter, experimental-community side to the trip.',
    budget_level: 'moderate',
    est_daily_budget_min: 1800,
    est_daily_budget_max: 4500,
    best_time_to_visit: 'October to March',
    attractions: ['White Town (French Quarter)', 'Promenade Beach', 'Auroville and Matrimandir viewpoint', 'Sri Aurobindo Ashram', 'Paradise Beach', 'Basilica of the Sacred Heart'],
    activities: ['Cycling through White Town', 'Sunrise walk on the Promenade', 'Cafe hopping', 'Visiting Auroville', 'Surf lesson at Serenity Beach'],
    food_recommendations: ['French bakery croissants', 'Creole and Franco-Tamil dishes', 'South Indian filter coffee', 'Fresh seafood'],
    travel_tips: ['Rent a bicycle or scooter for Auroville', 'The Promenade is closed to traffic in the evenings', 'Some Auroville spaces require advance passes — check on arrival', 'Carry sunscreen; the sun is strong year-round'],
    personalities: ['peaceful_explorer', 'social_traveler'],
    interests: ['cafes', 'photography', 'beaches', 'architecture', 'culture'],
    travel_styles: ['peaceful', 'slow', 'cultural'],
    categories: ['beaches', 'cafes', 'cultural', 'peaceful'],
  },
  {
    name: 'Gokarna',
    slug: 'gokarna',
    city: 'Gokarna',
    state: 'Karnataka',
    country: 'India',
    short_description: 'A temple town with quiet beaches linked by cliffside walking trails.',
    description:
      'Gokarna is a small pilgrimage town with a string of beaches to its south — Kudle, Om, Half Moon and Paradise — connected by coastal trails. It is quieter and simpler than Goa, with beach shacks, hammocks and long sunset walks. The beach trek is the highlight for most solo travellers.',
    budget_level: 'budget',
    est_daily_budget_min: 1000,
    est_daily_budget_max: 3000,
    best_time_to_visit: 'October to March',
    attractions: ['Mahabaleshwar Temple', 'Kudle Beach', 'Om Beach', 'Half Moon Beach', 'Paradise Beach'],
    activities: ['Beach-to-beach coastal trek', 'Sunset at Kudle Beach', 'Boat ride between beaches', 'Temple town walk'],
    food_recommendations: ['Udupi-style meals', 'Fish thali at beach shacks', 'Banana pancakes at cafes', 'Fresh coconut water'],
    travel_tips: ['Start the beach trek early and carry water', 'Avoid isolated trails after dark', 'Dress modestly in the temple town', 'Monsoon (June–September) makes trails slippery and seas rough'],
    personalities: ['peaceful_explorer', 'adventure_seeker', 'social_traveler'],
    interests: ['beaches', 'trekking', 'nature', 'spirituality'],
    travel_styles: ['backpacking', 'peaceful', 'adventure'],
    categories: ['beaches', 'peaceful', 'nature', 'adventure'],
  },
  {
    name: 'Hampi',
    slug: 'hampi',
    city: 'Hampi',
    state: 'Karnataka',
    country: 'India',
    short_description: 'Boulder landscapes and the ruins of the Vijayanagara Empire — a UNESCO World Heritage Site.',
    description:
      'Hampi’s ruined temples, bazaars and royal enclosures are scattered across a surreal landscape of giant granite boulders and banana plantations. It rewards slow exploration by bicycle or on foot, with sunrise and sunset viewpoints that solo travellers often share with others they meet on the way up.',
    budget_level: 'budget',
    est_daily_budget_min: 1000,
    est_daily_budget_max: 2800,
    best_time_to_visit: 'October to February',
    attractions: ['Virupaksha Temple', 'Vittala Temple and Stone Chariot', 'Hampi Bazaar', 'Lotus Mahal', 'Matanga Hill', 'Hemakuta Hill'],
    activities: ['Sunrise hike up Matanga Hill', 'Cycling between ruins', 'Coracle ride on the Tungabhadra', 'Bouldering', 'Sunset at Hemakuta Hill'],
    food_recommendations: ['South Indian thali', 'Banana-leaf meals', 'Mango lassi', 'Israeli and continental cafe food'],
    travel_tips: ['Spend at least two full days', 'Carry plenty of water — little shade at midday', 'Hire a licensed guide for the royal centre', 'Hampi is a protected site; respect the monuments'],
    personalities: ['adventure_seeker', 'peaceful_explorer'],
    interests: ['history', 'photography', 'architecture', 'cycling', 'bouldering'],
    travel_styles: ['cultural', 'backpacking', 'adventure'],
    categories: ['historical', 'cultural', 'adventure'],
  },
  {
    name: 'Manali',
    slug: 'manali',
    city: 'Manali',
    state: 'Himachal Pradesh',
    country: 'India',
    short_description: 'Snow-capped peaks, pine forests and a gateway to Himalayan adventure.',
    description:
      'Manali sits in the Kullu Valley surrounded by pine and deodar forests. Old Manali’s cafes and guesthouses are a social hub for travellers, while nearby Solang Valley and the Atal Tunnel route open up paragliding, snow activities and treks. It suits both cosy cafe days and active outdoor itineraries.',
    budget_level: 'moderate',
    est_daily_budget_min: 1500,
    est_daily_budget_max: 4000,
    best_time_to_visit: 'March to June for pleasant weather; December to February for snow',
    attractions: ['Old Manali', 'Hadimba Devi Temple', 'Solang Valley', 'Vashisht hot springs', 'Jogini Waterfall', 'Mall Road'],
    activities: ['Paragliding in Solang Valley', 'Jogini Waterfall trek', 'Cafe hopping in Old Manali', 'Day trip towards Atal Tunnel / Sissu', 'River-side walks along the Beas'],
    food_recommendations: ['Siddu', 'Trout fish', 'Thukpa and momos', 'Himachali dham (when available)'],
    travel_tips: ['Roads can close in heavy snow or landslides — keep buffer days', 'Permits may be required for Rohtang Pass', 'Layer clothing; evenings are cold year-round', 'Book adventure activities with registered operators'],
    personalities: ['adventure_seeker', 'social_traveler', 'peaceful_explorer'],
    interests: ['trekking', 'adventure', 'cafes', 'nature', 'snow'],
    travel_styles: ['adventure', 'backpacking', 'nature'],
    categories: ['mountains', 'adventure', 'nature', 'cafes'],
  },
  {
    name: 'McLeod Ganj',
    slug: 'mcleod-ganj',
    city: 'Dharamshala',
    state: 'Himachal Pradesh',
    country: 'India',
    short_description: 'Little Lhasa — Tibetan culture, monasteries and the Triund trek.',
    description:
      'McLeod Ganj, above Dharamshala, is home to the Tsuglagkhang Complex and a large Tibetan community. Its small streets are full of cafes, bookshops and momo stalls, and it is the starting point for the popular Triund trek. Many travellers come for a few days and stay for weeks of volunteering, courses or simply slowing down.',
    budget_level: 'budget',
    est_daily_budget_min: 1100,
    est_daily_budget_max: 3000,
    best_time_to_visit: 'March to June and September to November',
    attractions: ['Tsuglagkhang Complex', 'Bhagsu Waterfall', 'Dharamkot', 'St. John in the Wilderness church', 'Naddi viewpoint'],
    activities: ['Triund trek', 'Tibetan cooking class', 'Meditation or Buddhist philosophy course', 'Cafe hopping in Dharamkot', 'Walk to Bhagsu Waterfall'],
    food_recommendations: ['Momos', 'Thenthuk', 'Tingmo', 'Butter tea', 'Bakery cakes in Dharamkot'],
    travel_tips: ['Start Triund early and check weather before going', 'Monsoon (July–August) brings heavy rain', 'Be respectful in monasteries; ask before photographing monks', 'Many lanes are steep — pack comfortable shoes'],
    personalities: ['peaceful_explorer', 'adventure_seeker', 'social_traveler'],
    interests: ['trekking', 'culture', 'spirituality', 'cafes', 'volunteering'],
    travel_styles: ['spiritual', 'backpacking', 'slow'],
    categories: ['mountains', 'cultural', 'peaceful', 'cafes'],
  },
  {
    name: 'Varanasi',
    slug: 'varanasi',
    city: 'Varanasi',
    state: 'Uttar Pradesh',
    country: 'India',
    short_description: 'One of the world’s oldest living cities — ghats, rituals and the Ganga at dawn.',
    description:
      'Varanasi is intense, spiritual and unforgettable. Life unfolds along more than eighty ghats on the Ganga, from dawn bathing rituals to the evening aarti at Dashashwamedh Ghat. Narrow lanes hide temples, silk weavers and legendary street food. It is best experienced slowly and with an open mind.',
    budget_level: 'budget',
    est_daily_budget_min: 1000,
    est_daily_budget_max: 3000,
    best_time_to_visit: 'October to March',
    attractions: ['Dashashwamedh Ghat', 'Assi Ghat', 'Kashi Vishwanath Temple', 'Manikarnika Ghat (view respectfully)', 'Sarnath', 'Banaras Hindu University'],
    activities: ['Sunrise boat ride on the Ganga', 'Evening Ganga aarti', 'Old city lanes food walk', 'Day trip to Sarnath', 'Banarasi silk weaving visit'],
    food_recommendations: ['Kachori sabzi', 'Banarasi paan', 'Malaiyyo (winter only)', 'Tamatar chaat', 'Lassi in clay cups'],
    travel_tips: ['Do not photograph cremations at the burning ghats', 'Stay near Assi Ghat for a calmer base', 'Use official boat operators and agree on prices first', 'Lanes are maze-like — download offline maps'],
    personalities: ['peaceful_explorer', 'social_traveler'],
    interests: ['spirituality', 'culture', 'photography', 'history', 'street food'],
    travel_styles: ['cultural', 'spiritual'],
    categories: ['cultural', 'historical', 'city'],
  },
  {
    name: 'Jaipur',
    slug: 'jaipur',
    city: 'Jaipur',
    state: 'Rajasthan',
    country: 'India',
    short_description: 'The Pink City — hilltop forts, royal palaces and colourful bazaars.',
    description:
      'Jaipur, Rajasthan’s capital, packs grand forts, observatories and bazaars into a city that is easy to navigate. It is part of the Golden Triangle and has excellent options at every budget, from heritage hostels to palace hotels, which makes it a good first solo city trip.',
    budget_level: 'moderate',
    est_daily_budget_min: 1500,
    est_daily_budget_max: 5000,
    best_time_to_visit: 'October to March',
    attractions: ['Amber (Amer) Fort', 'Hawa Mahal', 'City Palace', 'Jantar Mantar', 'Nahargarh Fort', 'Patrika Gate'],
    activities: ['Sunset at Nahargarh Fort', 'Bazaar walk in Johari and Bapu Bazaar', 'Block-printing workshop', 'Early morning visit to Amber Fort', 'Photography at Patrika Gate'],
    food_recommendations: ['Pyaaz kachori', 'Laal maas', 'Dal baati churma', 'Lassi at local institutions', 'Ghewar (seasonal)'],
    travel_tips: ['Consider a composite ticket covering major monuments', 'Visit forts early to avoid heat and crowds', 'Bargain politely in bazaars', 'Use app-based cabs for fixed fares'],
    personalities: ['luxury_flyer', 'social_traveler', 'peaceful_explorer'],
    interests: ['history', 'architecture', 'shopping', 'photography', 'culture'],
    travel_styles: ['cultural', 'luxury', 'city'],
    categories: ['historical', 'cultural', 'city'],
  },
  {
    name: 'Munnar',
    slug: 'munnar',
    city: 'Munnar',
    state: 'Kerala',
    country: 'India',
    short_description: 'Rolling tea gardens, misty hills and cool mountain air in the Western Ghats.',
    description:
      'Munnar is a hill station of endless tea estates, waterfalls and viewpoints in Kerala’s Western Ghats. It is calm, green and ideal for unhurried solo travel — walking between plantations, visiting a tea museum, and watching mist roll across the valleys from a quiet homestay.',
    budget_level: 'moderate',
    est_daily_budget_min: 1600,
    est_daily_budget_max: 4500,
    best_time_to_visit: 'September to March',
    attractions: ['Tea Museum', 'Eravikulam National Park', 'Mattupetty Dam', 'Top Station', 'Attukad Waterfalls', 'Echo Point'],
    activities: ['Tea estate walk', 'Sunrise at Kolukkumalai', 'Wildlife spotting at Eravikulam (Nilgiri tahr)', 'Spice garden tour', 'Short treks around Lakshmi Hills'],
    food_recommendations: ['Kerala sadya', 'Appam with stew', 'Fresh estate tea', 'Puttu and kadala curry'],
    travel_tips: ['Eravikulam closes for part of the calving season (roughly Feb–Mar) — check before going', 'Roads are winding; carry motion-sickness tablets if needed', 'Evenings get cold — pack a light jacket', 'Homestays offer a warmer, more personal stay'],
    personalities: ['peaceful_explorer', 'luxury_flyer'],
    interests: ['nature', 'tea', 'photography', 'wildlife', 'trekking'],
    travel_styles: ['peaceful', 'nature', 'slow'],
    categories: ['mountains', 'nature', 'peaceful'],
  },
  {
    name: 'Coorg',
    slug: 'coorg',
    city: 'Madikeri',
    state: 'Karnataka',
    country: 'India',
    short_description: 'Coffee country — misty plantations, waterfalls and Kodava hospitality.',
    description:
      'Coorg (Kodagu) is a lush region of coffee and spice plantations, forested hills and waterfalls. Plantation homestays are the heart of the experience, often with home-cooked Kodava food and estate walks. It is a restful, nature-first destination with gentle treks for those who want them.',
    budget_level: 'moderate',
    est_daily_budget_min: 2000,
    est_daily_budget_max: 5000,
    best_time_to_visit: 'October to March; monsoon (July–September) for lush greenery',
    attractions: ['Abbey Falls', 'Raja’s Seat', 'Namdroling Monastery (Bylakuppe)', 'Dubare Elephant Camp', 'Tadiandamol peak', 'Madikeri Fort'],
    activities: ['Coffee plantation walk', 'Trek to Tadiandamol', 'Sunset at Raja’s Seat', 'Visit the Golden Temple at Bylakuppe', 'River walk at Dubare'],
    food_recommendations: ['Pandi curry (Kodava pork curry)', 'Akki roti', 'Kadambuttu', 'Fresh estate coffee'],
    travel_tips: ['Plantation homestays fill up on weekends — book ahead', 'Carry leech socks in monsoon', 'Public transport is limited; plan cabs for sightseeing', 'Respect private estate boundaries'],
    personalities: ['peaceful_explorer', 'luxury_flyer'],
    interests: ['nature', 'coffee', 'trekking', 'food'],
    travel_styles: ['peaceful', 'nature', 'slow'],
    categories: ['nature', 'mountains', 'peaceful'],
  },
  {
    name: 'Goa',
    slug: 'goa',
    city: 'Panaji',
    state: 'Goa',
    country: 'India',
    short_description: 'Beaches, Portuguese heritage, cafes and an easy social scene for solo travellers.',
    description:
      'Goa offers very different experiences depending on where you stay: lively beaches and hostels in the north, quieter coves in the south, and colourful Latin Quarter streets in Panaji. Its old churches, spice farms and cafes make it far more than a party destination, and it is one of India’s easiest places to meet other travellers.',
    budget_level: 'moderate',
    est_daily_budget_min: 1800,
    est_daily_budget_max: 6000,
    best_time_to_visit: 'November to February',
    attractions: ['Fontainhas (Latin Quarter)', 'Basilica of Bom Jesus', 'Palolem Beach', 'Chapora Fort', 'Dudhsagar Falls', 'Anjuna Flea Market'],
    activities: ['Heritage walk in Fontainhas', 'Sunset at Chapora Fort', 'Kayaking in South Goa', 'Spice plantation tour', 'Wednesday flea market at Anjuna'],
    food_recommendations: ['Goan fish curry rice', 'Prawn balchão', 'Bebinca', 'Poi bread', 'Cafe brunches in Assagao'],
    travel_tips: ['South Goa is calmer; North Goa is more social', 'Rent scooters only with a valid licence and wear a helmet', 'Swim only at beaches with lifeguards', 'Many beach shacks close during monsoon'],
    personalities: ['social_traveler', 'luxury_flyer', 'peaceful_explorer'],
    interests: ['beaches', 'cafes', 'nightlife', 'history', 'food'],
    travel_styles: ['social', 'beach', 'luxury'],
    categories: ['beaches', 'cafes', 'city', 'historical'],
  },
];
