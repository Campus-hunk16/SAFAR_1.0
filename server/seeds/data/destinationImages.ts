/**
 * Verified, freely licensed destination photos from Wikimedia Commons.
 * Each URL was checked to load (1280 px) and to show the right place.
 * Licence terms (CC BY / CC BY-SA) require crediting the author — the
 * `credit` field is displayed with the image in the UI.
 */
export interface ImageSeed {
  slug: string; // destination slug
  url: string;
  alt: string;
  credit: string;
}

const commons = (path: string) => `https://upload.wikimedia.org/wikipedia/commons/thumb/${path}`;

export const destinationImages: ImageSeed[] = [
  {
    slug: 'udaipur',
    url: commons('6/6f/Evening_view%2C_City_Palace%2C_Udaipur.jpg/1280px-Evening_view%2C_City_Palace%2C_Udaipur.jpg'),
    alt: 'City Palace of Udaipur lit up in the evening above Lake Pichola',
    credit: 'Geri from Biel/Bienne · CC BY-SA 2.0 · Wikimedia Commons',
  },
  {
    slug: 'rishikesh',
    url: commons('7/75/Rishikesh-Lakshman_Jhula_by_Kaustubh_Nayyar.jpg/1280px-Rishikesh-Lakshman_Jhula_by_Kaustubh_Nayyar.jpg'),
    alt: 'Lakshman Jhula bridge over the Ganga with green Himalayan foothills behind',
    credit: 'Kaustubh Nayyar · CC BY-SA 4.0 · Wikimedia Commons',
  },
  {
    slug: 'pondicherry',
    url: commons('8/8c/Pondicherry-Rock_beach_aerial_view.jpg/1280px-Pondicherry-Rock_beach_aerial_view.jpg'),
    alt: 'Aerial view of Pondicherry’s Rock Beach promenade and the Bay of Bengal',
    credit: 'Karthik Easvur · CC BY-SA 3.0 · Wikimedia Commons',
  },
  {
    slug: 'gokarna',
    url: 'https://upload.wikimedia.org/wikipedia/commons/d/dd/Delight_india.jpg',
    alt: 'Curved beach and green headland on the coast near Gokarna',
    credit: 'Aleksriis · CC BY-SA 4.0 · Wikimedia Commons',
  },
  {
    slug: 'hampi',
    url: commons(
      'd/dd/Wide_angle_of_Galigopuram_of_Virupaksha_Temple%2C_Hampi_%2804%29_%28cropped%29.jpg/1280px-Wide_angle_of_Galigopuram_of_Virupaksha_Temple%2C_Hampi_%2804%29_%28cropped%29.jpg',
    ),
    alt: 'Ancient ruins and temple gateway at Hampi among boulder hills',
    credit: 'iMahesh · CC BY-SA 4.0 · Wikimedia Commons',
  },
  {
    slug: 'manali',
    url: commons('0/03/Manali_City.jpg/1280px-Manali_City.jpg'),
    alt: 'Manali town beneath snow-dusted, pine-covered mountains',
    credit: 'Neerajsinghazm · CC BY-SA 4.0 · Wikimedia Commons',
  },
  {
    slug: 'mcleod-ganj',
    url: commons(
      '4/44/McLeod_Ganj_Dharamkot_Dharmsala_Himachal_Pradesh_India_April_2014.jpg/1280px-McLeod_Ganj_Dharamkot_Dharmsala_Himachal_Pradesh_India_April_2014.jpg',
    ),
    alt: 'A lone hiker on a ridge above McLeod Ganj facing snowy Dhauladhar peaks',
    credit: 'Rignam Wangkhang · CC BY 2.0 · Wikimedia Commons',
  },
  {
    slug: 'varanasi',
    url: commons('a/ad/Dasaswamedh_ghat-varanasi_india-andres_larin.jpg/1280px-Dasaswamedh_ghat-varanasi_india-andres_larin.jpg'),
    alt: 'Boats moored along Dashashwamedh Ghat on the Ganga in Varanasi',
    credit: 'Saaremees · CC BY-SA 4.0 · Wikimedia Commons',
  },
  {
    slug: 'jaipur',
    url: commons(
      '4/41/East_facade_Hawa_Mahal_Jaipur_from_ground_level_%28July_2022%29_-_img_01.jpg/1280px-East_facade_Hawa_Mahal_Jaipur_from_ground_level_%28July_2022%29_-_img_01.jpg',
    ),
    alt: 'The pink honeycomb facade of Hawa Mahal in Jaipur',
    credit: 'Chainwit. · CC BY-SA 4.0 · Wikimedia Commons',
  },
  {
    slug: 'munnar',
    url: commons('b/b9/Munnar_Overview.jpg/1280px-Munnar_Overview.jpg'),
    alt: 'Munnar town nestled among green hills of the Western Ghats',
    credit: 'Kondephy · CC BY-SA 4.0 · Wikimedia Commons',
  },
  {
    slug: 'coorg',
    url: commons('1/17/Tadiandamol_Valley%2C_Western_Ghats.jpg/1280px-Tadiandamol_Valley%2C_Western_Ghats.jpg'),
    alt: 'Lush green Tadiandamol valley in Coorg under monsoon clouds',
    credit: 'Jyotirmoy · CC BY-SA 4.0 · Wikimedia Commons',
  },
  {
    slug: 'goa',
    url: commons('9/9c/Palolem_Beach%2C_South_Goa.jpg/1280px-Palolem_Beach%2C_South_Goa.jpg'),
    alt: 'Palm-fringed Palolem Beach in South Goa',
    credit: 'iMahesh · CC BY-SA 4.0 · Wikimedia Commons',
  },
];
