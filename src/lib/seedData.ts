import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type { Category, DiningTable, Product, RestaurantSettings } from '../types';

export const HERO_IMAGE = '/src/assets/images/hero_fine_dining_1798465263338.jpg';

export const GALLERY_IMAGES = [
  {
    label: 'Wagyu & Trufas Negras',
    url: '/src/assets/images/dish_wagyu_truffle_1798465263525.jpg',
  },
  {
    label: 'Lagosta ao Açafrão',
    url: '/src/assets/images/dish_lobster_risotto_1798465263716.jpg',
  },
  {
    label: 'Burrata Artesanal',
    url: '/src/assets/images/dish_burrata_heirloom_1798465263341.jpg',
  },
  {
    label: 'Esfera de Chocolate & Ouro',
    url: '/src/assets/images/dessert_gold_chocolate_1798465263775.jpg',
  },
  {
    label: 'Negroni Defumado',
    url: '/src/assets/images/cocktail_smoked_negroni_1798465264562.jpg',
  },
  {
    label: 'Salão Menuê',
    url: HERO_IMAGE,
  },
];

export const DEFAULT_SETTINGS: RestaurantSettings = {
  name: 'Menuê',
  tagline: 'Alta gastronomia contemporânea em cada detalhe',
  serviceFeePercent: 10,
  currency: 'BRL',
  phone: '(11) 3082-9410',
  address: 'Rua Haddock Lobo, 1626 — Jardins, São Paulo',
  hours: 'Terça a Domingo · 19h às 00h',
  instagram: '@menue.app',
};

export const INITIAL_CATEGORIES: Category[] = [
  {
    id: 'entradas',
    name: 'Entradas',
    description: 'Pequenos prelúdios autorais para despertar o paladar',
    sortOrder: 1,
    active: true,
  },
  {
    id: 'principais',
    name: 'Pratos Principais',
    description: 'Cortes nobres e frutos do mar executados com precisão',
    sortOrder: 2,
    active: true,
  },
  {
    id: 'sobremesas',
    name: 'Sobremesas',
    description: 'Confeitaria francesa com ingredientes brasileiros raros',
    sortOrder: 3,
    active: true,
  },
  {
    id: 'drinks',
    name: 'Carta de Drinks',
    description: 'Coquetelaria clássica defumada e criações sazonais',
    sortOrder: 4,
    active: true,
  },
  {
    id: 'experiencias',
    name: 'Experiências',
    description: 'Degustações e serviços exclusivos para a sua mesa',
    sortOrder: 5,
    active: true,
  },
];

export const INITIAL_PRODUCTS: Product[] = [
  {
    id: 'burrata-heirloom',
    name: 'Burrata Artesanal & Tomates Confits',
    categoryId: 'entradas',
    categoryName: 'Entradas',
    description:
      'Burrata fresca de búfala aberta à mesa com tomates heirloom braseados, pérolas de aceto balsâmico envelhecido, azeite de manjericão prensado a frio e pinolis tostados.',
    price: 88,
    imageUrl: '/src/assets/images/dish_burrata_heirloom_1798465263341.jpg',
    featured: true,
    available: true,
    prepTime: '12 min',
    servingNote: 'Para compartilhar',
    sortOrder: 1,
  },
  {
    id: 'wagyu-trufa-negra',
    name: 'Medalhão de Wagyu & Trufas Negras',
    categoryId: 'principais',
    categoryName: 'Pratos Principais',
    description:
      'Filé mignon Wagyu selado na manteiga clarificada, demi-glace de vinho tinto reserva, lâminas frescas de trufa negra e mousseline aveludada de mandioquinha.',
    price: 268,
    imageUrl: '/src/assets/images/dish_wagyu_truffle_1798465263525.jpg',
    featured: true,
    available: true,
    prepTime: '22 min',
    servingNote: 'Individual',
    sortOrder: 2,
  },
  {
    id: 'lagosta-risoto-acafrao',
    name: 'Lagosta ao Açafrão & Champanhe',
    categoryId: 'principais',
    categoryName: 'Pratos Principais',
    description:
      'Cauda de lagosta pochê em manteiga de ervas sobre risoto cremoso de açafrão espanhol e redução de champanhe Brut, finalizada com folha de ouro 24k.',
    price: 295,
    imageUrl: '/src/assets/images/dish_lobster_risotto_1798465263716.jpg',
    featured: true,
    available: true,
    prepTime: '25 min',
    servingNote: 'Individual',
    sortOrder: 3,
  },
  {
    id: 'esfera-chocolate-ouro',
    name: 'Esfera de Chocolate 70% & Ouro',
    categoryId: 'sobremesas',
    categoryName: 'Sobremesas',
    description:
      'Cúpula brilhante de chocolate Valrhona 70% pincelada com pó dourado comestível, caramelo salgado morno, tuile de cacau e gelato de baunilha de Madagascar.',
    price: 74,
    imageUrl: '/src/assets/images/dessert_gold_chocolate_1798465263775.jpg',
    featured: false,
    available: true,
    prepTime: '14 min',
    servingNote: 'Individual',
    sortOrder: 4,
  },
  {
    id: 'negroni-defumado',
    name: 'Negroni Defumado em Carvalho',
    categoryId: 'drinks',
    categoryName: 'Carta de Drinks',
    description:
      'Gim botânico artesanal, vermute tinto envelhecido e bitter italiano servidos sobre esfera de gelo cristalino, defumação aromática em lascas de carvalho e casca de laranja.',
    price: 68,
    imageUrl: '/src/assets/images/cocktail_smoked_negroni_1798465264562.jpg',
    featured: false,
    available: true,
    prepTime: '6 min',
    servingNote: 'Taça cristal',
    sortOrder: 5,
  },
  {
    id: 'menu-degustacao-chef',
    name: 'Menu Degustação do Chef (7 Tempos)',
    categoryId: 'experiencias',
    categoryName: 'Experiências',
    description:
      'Percurso autoral completo com sete pratos sazonais selecionados pelo chef executivo, pão de fermentação natural e mise-en-scène de sobremesa à mesa.',
    price: 490,
    imageUrl: '',
    featured: false,
    available: true,
    prepTime: '90 min',
    servingNote: 'Por pessoa',
    sortOrder: 6,
  },
  {
    id: 'harmonizacao-sommelier',
    name: 'Harmonização do Sommelier',
    categoryId: 'experiencias',
    categoryName: 'Experiências',
    description:
      'Seleção de cinco taças de vinhos raros do Velho e Novo Mundo conduzida pelo nosso sommelier chefe para acompanhar o jantar.',
    price: 340,
    imageUrl: '',
    featured: false,
    available: true,
    prepTime: 'Serviço contínuo',
    servingNote: '5 taças',
    sortOrder: 7,
  },
  {
    id: 'tartare-vieiras-limao',
    name: 'Crudo de Vieiras & Yuzu',
    categoryId: 'entradas',
    categoryName: 'Entradas',
    description:
      'Vieiras canadenses fatiadas finamente sobre emulsão cítrica de yuzu, óleo de cebolinha verde, flor de sal e raspas de limão siciliano.',
    price: 112,
    imageUrl: '',
    featured: false,
    available: true,
    prepTime: '10 min',
    servingNote: 'Individual',
    sortOrder: 8,
  },
];

export const INITIAL_TABLES: DiningTable[] = [
  { id: 'mesa-01', number: '01', label: 'Salão Principal', seats: 2, active: true },
  { id: 'mesa-02', number: '02', label: 'Salão Principal', seats: 4, active: true },
  { id: 'mesa-03', number: '03', label: 'Varanda Jardins', seats: 4, active: true },
  { id: 'mesa-vip-01', number: 'VIP 01', label: 'Adega Privativa', seats: 8, active: true },
];

export async function seedInitialCatalog(): Promise<void> {
  try {
    const batch = writeBatch(db);

    for (const cat of INITIAL_CATEGORIES) {
      batch.set(doc(db, 'categories', cat.id), {
        name: cat.name,
        description: cat.description ?? '',
        sortOrder: cat.sortOrder,
        active: cat.active,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const prod of INITIAL_PRODUCTS) {
      batch.set(doc(db, 'products', prod.id), {
        name: prod.name,
        categoryId: prod.categoryId,
        categoryName: prod.categoryName,
        description: prod.description ?? '',
        price: prod.price,
        imageUrl: prod.imageUrl ?? '',
        featured: prod.featured,
        available: prod.available,
        prepTime: prod.prepTime ?? '',
        servingNote: prod.servingNote ?? '',
        sortOrder: prod.sortOrder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const table of INITIAL_TABLES) {
      batch.set(doc(db, 'tables', table.id), {
        number: table.number,
        label: table.label,
        seats: table.seats,
        active: table.active,
        createdAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'settings', 'restaurant'), {
      ...DEFAULT_SETTINGS,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch-seed');
  }
}
