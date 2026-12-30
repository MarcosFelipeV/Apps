import { jsPDF } from 'jspdf';
import type { RestaurantSettings } from '../types';
import { formatBRL, normalizeSlug, sanitizeHexColor } from './crypto';
import { hexToRgb } from './theme';

interface ManualStats {
  categoriesCount: number;
  productsCount: number;
  tablesCount: number;
  ordersCount: number;
  appUrl: string;
}

function cleanPdfText(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2013/g, '-')
    .replace(/\u2014/g, ' - ')
    .replace(/\u2022/g, '-')
    .replace(/\u2192/g, '->')
    .trim();
}

export function downloadAdminManualPdf(
  settings: RestaurantSettings,
  stats: ManualStats
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 16;
  const contentWidth = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 20;

  const brandName = cleanPdfText(settings.name || 'Menuê');
  const appName = cleanPdfText(settings.appName || settings.name || 'Menuê');
  const niche = cleanPdfText(settings.businessNiche || 'Negócio Personalizado');
  const catalogLabel = cleanPdfText(settings.catalogLabel || 'Cardápio');
  const unitLabel = cleanPdfText(settings.unitLabel || 'Mesa');
  const accentHex = sanitizeHexColor(settings.primaryColor, '#C9A96E');
  const accentRgb = hexToRgb(accentHex);

  const darkBg = { r: 15, g: 16, b: 20 };
  const inkDark = { r: 24, g: 24, b: 28 };
  const inkMuted = { r: 92, g: 92, b: 100 };
  const softFill = { r: 246, g: 245, b: 242 };
  const borderLight = { r: 222, g: 219, b: 212 };

  let y = 0;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage();
      y = 20;
    }
  };

  const drawSectionHeader = (partLabel: string, title: string) => {
    ensureSpace(22);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(accentRgb.r, accentRgb.g, accentRgb.b);
    doc.text(cleanPdfText(partLabel.toUpperCase()), marginX, y);
    y += 5.5;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(inkDark.r, inkDark.g, inkDark.b);
    doc.text(cleanPdfText(title), marginX, y);
    y += 3;

    doc.setDrawColor(accentRgb.r, accentRgb.g, accentRgb.b);
    doc.setLineWidth(0.6);
    doc.line(marginX, y, marginX + 26, y);
    doc.setDrawColor(borderLight.r, borderLight.g, borderLight.b);
    doc.setLineWidth(0.25);
    doc.line(marginX + 27, y, pageWidth - marginX, y);
    y += 7;
  };

  const drawSubSection = (heading: string, paragraphs: string[], bullets?: string[]) => {
    ensureSpace(18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(inkDark.r, inkDark.g, inkDark.b);
    const headingLines = doc.splitTextToSize(cleanPdfText(heading), contentWidth);
    doc.text(headingLines, marginX, y);
    y += headingLines.length * 5.2 + 1.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(inkMuted.r, inkMuted.g, inkMuted.b);

    for (const para of paragraphs) {
      const lines = doc.splitTextToSize(cleanPdfText(para), contentWidth);
      ensureSpace(lines.length * 4.6 + 3);
      doc.text(lines, marginX, y);
      y += lines.length * 4.6 + 2.2;
    }

    if (bullets && bullets.length > 0) {
      for (const item of bullets) {
        const lines = doc.splitTextToSize(cleanPdfText(item), contentWidth - 6);
        ensureSpace(lines.length * 4.5 + 2);
        doc.setFillColor(accentRgb.r, accentRgb.g, accentRgb.b);
        doc.circle(marginX + 1.6, y - 1.2, 0.85, 'F');
        doc.setTextColor(inkDark.r, inkDark.g, inkDark.b);
        doc.text(lines, marginX + 5.5, y);
        y += lines.length * 4.5 + 1.6;
      }
      y += 2;
    }
    y += 2.5;
  };

  const drawTroubleshootCard = (problem: string, cause: string, solution: string) => {
    const titleLines = doc.splitTextToSize(cleanPdfText(problem), contentWidth - 10);
    const causeLines = doc.splitTextToSize(cleanPdfText(`Causa provavel: ${cause}`), contentWidth - 10);
    const solLines = doc.splitTextToSize(cleanPdfText(`Como resolver: ${solution}`), contentWidth - 10);
    const cardHeight =
      7 + titleLines.length * 4.8 + causeLines.length * 4.4 + solLines.length * 4.4 + 6;

    ensureSpace(cardHeight + 4);

    doc.setFillColor(softFill.r, softFill.g, softFill.b);
    doc.setDrawColor(borderLight.r, borderLight.g, borderLight.b);
    doc.setLineWidth(0.25);
    doc.roundedRect(marginX, y, contentWidth, cardHeight, 2.5, 2.5, 'FD');

    let innerY = y + 6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(inkDark.r, inkDark.g, inkDark.b);
    doc.text(titleLines, marginX + 5, innerY);
    innerY += titleLines.length * 4.8 + 1.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(inkMuted.r, inkMuted.g, inkMuted.b);
    doc.text(causeLines, marginX + 5, innerY);
    innerY += causeLines.length * 4.4 + 1.5;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(inkDark.r, inkDark.g, inkDark.b);
    doc.text(solLines, marginX + 5, innerY);

    y += cardHeight + 4.2;
  };

  // ==================== CAPA / CABEÇALHO EXECUTIVO ====================
  doc.setFillColor(darkBg.r, darkBg.g, darkBg.b);
  doc.rect(0, 0, pageWidth, 64, 'F');

  // Faixa de destaque na cor do cliente
  doc.setFillColor(accentRgb.r, accentRgb.g, accentRgb.b);
  doc.rect(0, 62.5, pageWidth, 1.8, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(accentRgb.r, accentRgb.g, accentRgb.b);
  doc.text(cleanPdfText('MANUAL DO ADMINISTRADOR  ·  GUIA DE OPERACAO E SUPORTE'), marginX, 17);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(245, 243, 239);
  const coverTitle = doc.splitTextToSize(cleanPdfText(`${appName} - ${brandName}`), contentWidth);
  doc.text(coverTitle.slice(0, 2), marginX, 29);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(200, 196, 188);
  const todayStr = new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date());
  doc.text(
    cleanPdfText(`Nicho: ${niche}  ·  Gerado em ${todayStr}`),
    marginX,
    46
  );
  doc.text(
    cleanPdfText(`Endereco do aplicativo: ${stats.appUrl || 'Link da sua hospedagem'}`),
    marginX,
    53
  );

  y = 74;

  // Cartão resumo das configurações atuais personalizadas
  const channels: string[] = [];
  if (settings.allowTableOrders !== false) channels.push(`No local (${unitLabel})`);
  if (settings.allowCounterPickup !== false) channels.push('Balcao / Retirada');
  if (settings.allowDelivery) channels.push('Entrega (Delivery)');

  const summaryRows = [
    ['Empresa / Loja', brandName, 'Nome do Aplicativo', appName],
    ['Catalogo / Unidade', `${catalogLabel} / ${unitLabel}`, 'Status Atual', settings.storeOpen !== false ? 'Aberto para pedidos' : 'Pausado / Fechado'],
    ['Taxa de Servico', `${settings.serviceFeePercent ?? 0}%`, 'Pedido Minimo', settings.minOrderValue ? formatBRL(settings.minOrderValue) : 'Sem minimo'],
    ['Taxa de Entrega', settings.deliveryFee ? formatBRL(settings.deliveryFee) : 'Gratis / Nao aplicada', 'Canais Ativos', channels.join(', ') || 'No local'],
    ['Telefone / WhatsApp', cleanPdfText(settings.whatsapp || settings.phone || 'Nao informado'), 'Horario', cleanPdfText(settings.hours || 'Nao informado')],
    ['Itens / Categorias', `${stats.productsCount} itens em ${stats.categoriesCount} categorias`, 'Pontos / Pedidos', `${stats.tablesCount} ${unitLabel.toLowerCase()}(s) · ${stats.ordersCount} pedido(s)`],
  ];

  doc.setFillColor(softFill.r, softFill.g, softFill.b);
  doc.setDrawColor(borderLight.r, borderLight.g, borderLight.b);
  doc.setLineWidth(0.25);
  doc.roundedRect(marginX, y, contentWidth, 56, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(inkDark.r, inkDark.g, inkDark.b);
  doc.text('Resumo da configuracao personalizada atual', marginX + 5, y + 6.5);

  let ry = y + 13;
  const colW = (contentWidth - 14) / 2;
  for (const [k1, v1, k2, v2] of summaryRows) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(inkMuted.r, inkMuted.g, inkMuted.b);
    doc.text(cleanPdfText(k1), marginX + 5, ry);
    doc.text(cleanPdfText(k2), marginX + 5 + colW + 4, ry);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(inkDark.r, inkDark.g, inkDark.b);
    doc.text(cleanPdfText(v1).slice(0, 40), marginX + 5, ry + 3.6);
    doc.text(cleanPdfText(v2).slice(0, 40), marginX + 5 + colW + 4, ry + 3.6);
    ry += 7.2;
  }

  y += 65;

  // ==================== PARTE 1: FORMA DE USO ====================
  drawSectionHeader('Parte 1 de 2', 'Forma de uso do aplicativo');

  drawSubSection(
    '1. Acesso ao Painel Administrativo e gestao de usuarios',
    [
      'O acesso utiliza um sistema rapido e seguro baseado em Primeiro Nome, Sobrenome e senha numerica de 4 digitos (PIN), sem burocracia de cadastros longos. Tambem ha suporte opcional para login com conta Google.',
    ],
    [
      'Primeiro acesso como Administrador: toque em "Painel" ou "Entrar", selecione a aba "Criar conta", escolha o perfil "Administrador", digite seu Primeiro Nome, Sobrenome e crie seu PIN de 4 digitos.',
      'Acesso direto: sempre que um Administrador faz login, o sistema abre automaticamente o Painel Administrativo completo.',
      'Modo Administrador no catalogo: ao clicar em "Ver loja / cardapio", uma barra superior de controle permite criar novos itens, editar qualquer produto diretamente no card e retornar ao painel em um toque.',
      'Contas de Clientes: clientes podem navegar e pedir sem cadastro obrigatorio, ou criar conta rapida de Cliente para preencher o nome automaticamente nos pedidos.',
    ]
  );

  drawSubSection(
    '2. Personalizacao completa da sua marca (White-Label)',
    [
      'Na aba "Personalizacao" da barra lateral voce adapta 100% do visual e dos textos do aplicativo ao seu nicho de negocio, com atualizacao imediata na nuvem para todos os celulares:',
    ],
    [
      'Identidade e Logotipo: defina o Nome do Aplicativo, Nome da Empresa/Loja, Nicho de Negocio e os termos da interface (ex.: Cardapio ou Catalogo; Mesa, Sala ou Cadeira). Envie sua logo do computador/celular (PNG, JPG ou WebP) ou cole uma URL HTTPS.',
      'Paleta de Cores: escolha uma das 6 paletas prontas de alto padrao (incluindo tema claro e temas escuros) ou ajuste livremente a Cor Principal (botoes/destaques), Cor de Fundo, Cor de Cartoes e Cor dos Textos. O contraste dos botoes e calculado automaticamente.',
      'Imagens de Capa e Banner Promocional: troque a foto principal de capa e ative ou desative o banner promocional no meio da pagina com titulo, descricao, foto propria e botao de acao (link interno ou externo).',
      'Tela de Carregamento (Splash Screen): ative uma abertura personalizada com seu logotipo, cor ou imagem de fundo, titulo e mensagem de boas-vindas. Clique em "Pre-visualizar tela de carregamento" para testar instantaneamente.',
      'Mensagens de Boas-Vindas e Contatos: edite o titulo principal, o texto de boas-vindas, a mensagem de confirmacao apos o pedido, telefone, WhatsApp clicavel, e-mail, site, Instagram, endereco e horario.',
    ]
  );

  drawSubSection(
    `3. Cadastro de Categorias e ${catalogLabel}`,
    [
      `Mantenha seu ${catalogLabel.toLowerCase()} sempre atualizado sem depender de programadores ou graficas:`,
    ],
    [
      'Sincronizacao inicial: se o catalogo demonstrativo estiver ativo, clique em "Publicar catalogo modelo" (ou edite qualquer item) para gravar a base inicial no seu banco de dados Firebase.',
      'Categorias: na aba "Categorias", crie secoes na ordem desejada (ex.: Entradas, Combos, Cortes, Procedimentos, Produtos Exclusivos) e remova secoes que nao utiliza.',
      'Produtos e Servicos: na aba "Catalogo", clique em "Novo item" para cadastrar nome, categoria, preco em reais (ex.: 49,90), descricao, tempo estimado, observacao e foto (upload, galeria ou URL HTTPS).',
      'Destaques e Pausa Rapida: marque "Destacar no topo" para exibir ate 3 itens principais em evidencia. Use "Pausar" para ocultar temporariamente um item sem exclui-lo.',
    ]
  );

  drawSubSection(
    `4. Gestao de Pedidos em Tempo Real e Regras de Negocio`,
    [
      'Todos os pedidos feitos pelos clientes chegam instantaneamente na aba "Pedidos" com codigo unico, identificacao do cliente, local/modalidade, itens, observacoes e valor total.',
    ],
    [
      'Fluxo de atendimento: altere o status de cada pedido entre Recebido -> Em preparo -> Pronto -> Entregue (ou Cancelado) usando o seletor do cartao.',
      'Regras de negocio (aba "Regras & Contatos"): configure se o estabelecimento esta Aberto ou Fechado no momento, defina taxa de servico (%), valor minimo de pedido, taxa de entrega, formas de pagamento aceitas e quais canais estao habilitados (Atendimento no local, Retirada no balcao ou Entrega).',
      'Observacoes e politica: preencha a nota de regras de negocio para exibir orientacoes claras no rodape e na sacola antes do cliente confirmar.',
    ]
  );

  drawSubSection(
    `5. QR Codes por ${unitLabel} e Instalacao como Aplicativo (PWA)`,
    [
      'O sistema funciona diretamente pelo navegador em iPhone, Android e computador, sem precisar publicar na Play Store nem na App Store, e ainda permite instalacao na tela inicial:',
    ],
    [
      `QR Codes exclusivos: na aba "${unitLabel}s & QR", cadastre cada ${unitLabel.toLowerCase()} ou ponto de atendimento. Clique em "QR Code" para copiar o link direto (?mesa=XX), baixar a imagem em alta resolucao (PNG) ou imprimir o cartao pronto.`,
      'Instalacao no Android: ao abrir o link no Chrome, toque no botao "Instalar aplicativo" no topo/rodape do site ou no menu "Adicionar a tela inicial".',
      'Instalacao no iPhone (iOS): abra no Safari, toque no icone de Compartilhar (quadrado com seta para cima) e escolha "Adicionar a Tela de Inicio".',
    ]
  );

  // ==================== PARTE 2: SOLUÇÃO DE PROBLEMAS ====================
  drawSectionHeader('Parte 2 de 2', 'Como resolver problemas que possam surgir');

  drawTroubleshootCard(
    '1. Nao consigo acessar o Painel Administrativo ou esqueci a senha de 4 digitos',
    'Voce pode estar logado com uma conta de perfil "Cliente", ou digitou o nome/sobrenome diferente do cadastro original (acentos e espacos extras nao alteram o ID, mas nomes diferentes criam outra conta).',
    'Clique em "Entrar" -> "Sair da conta" se estiver como Cliente. Em seguida, entre com o Primeiro Nome, Sobrenome e PIN de Administrador. Se esqueceu o PIN, crie uma nova conta de Administrador com outro nome/sobrenome (ex.: seu nome completo) ou remova o documento antigo na colecao "accounts" no console do Firebase.'
  );

  drawTroubleshootCard(
    '2. Alterei logotipo, cores, capa ou precos, mas nao apareceu em outro aparelho',
    'Falta clicar em "Salvar" no final da secao, oscilacao temporaria de internet ou cache antigo do navegador/PWA no outro dispositivo.',
    'Confirme se a notificacao de sucesso apareceu ao salvar no Painel Administrativo. No outro celular, verifique se ha conexao com a internet e recarregue a pagina (puxe para baixo para atualizar). Se estiver usando o app instalado, feche e abra novamente.'
  );

  drawTroubleshootCard(
    '3. Uma imagem de logotipo, capa, banner ou produto nao carrega ou e recusada',
    'Links de sites que bloqueiam incorporacao externa (hotlink), URLs que nao comecam com https://, arquivos SVG ou imagens extremamente grandes acima do limite de armazenamento.',
    'Prefira usar o botao "Enviar imagem" dentro do painel, que redimensiona e comprime automaticamente fotos PNG, JPG e WebP para carregamento ultrarrapido. Se colar um link externo, teste abrir o endereco em uma aba anonima e certifique-se de que comeca com https://.'
  );

  drawTroubleshootCard(
    '4. O cliente relata que nao consegue finalizar o pedido na sacola',
    'As regras de negocio configuradas podem estar impedindo o envio: loja marcada como "Fechada", carrinho abaixo do "Pedido minimo", campo "Seu nome" em branco ou todos os canais de atendimento desativados.',
    'Abra o Painel Administrativo -> "Regras & Contatos" e verifique se a opcao "Aceitando pedidos (Estabelecimento aberto)" esta ativada, se pelo menos uma modalidade (Local, Retirada ou Entrega) esta marcada e se o valor minimo esta compativel com seus precos.'
  );

  drawTroubleshootCard(
    '5. O QR Code abre o aplicativo mas nao seleciona o numero da mesa/local',
    'O QR Code foi gerado com o link principal sem o parametro "?mesa=" ou a mesa foi excluida depois da impressao.',
    'Acesse o Painel -> "Mesas & QR", confira se o numero/codigo esta cadastrado e ativo, e gere o PNG ou impressao diretamente pelo botao "QR Code" do painel. O link sempre deve terminar com ?mesa=NUMERO.'
  );

  drawTroubleshootCard(
    '6. Mensagem de erro ao salvar dados ou erro de permissao no Firebase',
    'Algum campo excedeu o limite maximo de caracteres das regras de seguranca do Firestore, o preco foi informado como zero/invalido, ou o limite diario gratuito do banco Firebase foi atingido.',
    'Verifique se os textos nao ultrapassam o limite dos campos, se o preco e maior que zero e se a conexao esta estavel. Em caso de cota diaria atingida, a cota gratuita do Firebase renova diariamente; para alto volume comercial, ative o plano Blaze no console do Firebase.'
  );

  drawTroubleshootCard(
    '7. A tela de carregamento (Splash) nao aparece ou quero testa-la novamente',
    'Para nao atrasar a navegacao repetida, a tela de carregamento aparece automaticamente uma vez por sessao do navegador quando esta ativada.',
    'No Painel Administrativo -> "Personalizacao", confirme que "Ativar tela de carregamento" esta marcado, salve as alteracoes e use o botao "Pre-visualizar tela de carregamento" para visualizar o resultado imediatamente.'
  );

  drawTroubleshootCard(
    '8. Quero desfazer a paleta de cores personalizada ou restaurar os textos padrao',
    'Combinacoes de cores muito parecidas entre fundo e texto podem reduzir o contraste ou fugir da identidade desejada.',
    'Na aba "Personalizacao", clique em qualquer uma das 6 paletas prontas (como "Obsidiana & Champanhe" ou "Atelier Claro & Espresso") ou clique em "Restaurar padrao" e salve para recuperar imediatamente um visual equilibrado e legivel.'
  );

  // Bloco final de suporte e rodapé de paginação
  ensureSpace(22);
  doc.setFillColor(darkBg.r, darkBg.g, darkBg.b);
  doc.roundedRect(marginX, y, contentWidth, 18, 2.5, 2.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(accentRgb.r, accentRgb.g, accentRgb.b);
  doc.text(cleanPdfText('Suporte e personalizacao avancada'), marginX + 5, y + 6.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(235, 232, 226);
  const supportLine = settings.email || settings.phone || settings.website
    ? `Contato configurado: ${[settings.email, settings.phone, settings.website].filter(Boolean).join(' · ')}`
    : 'Configure seus canais de contato e suporte na aba "Regras & Contatos" do Painel Administrativo.';
  doc.text(cleanPdfText(supportLine).slice(0, 105), marginX + 5, y + 12.5);

  // Numeração de páginas em todas as folhas
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(borderLight.r, borderLight.g, borderLight.b);
    doc.setLineWidth(0.2);
    doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(inkMuted.r, inkMuted.g, inkMuted.b);
    doc.text(
      cleanPdfText(`Manual do Administrador · ${brandName} (${appName})`),
      marginX,
      pageHeight - 8.5
    );
    doc.text(
      `Pagina ${p} de ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 8.5,
      { align: 'right' }
    );
  }

  const fileSlug = normalizeSlug(appName || brandName || 'aplicativo').replace(/_/g, '-');
  doc.save(`manual-administrador-${fileSlug || 'app'}.pdf`);
}
