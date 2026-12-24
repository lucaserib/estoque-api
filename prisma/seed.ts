import {
  PrismaClient,
  CanalVenda,
  StatusVendaCanal,
  FreteOrigem,
  ModoFaturamento,
  RegimeTributario, OrigemFreteComprador } from "@prisma/client";
import { hash } from "bcryptjs";
import { calcularVenda } from "../src/modules/financeiro/relatorios/motor";
import { competenciaDe } from "../src/modules/financeiro/dominio/imposto";
import { mapearCobranca } from "../src/modules/financeiro/canais/mercadoLivre/mapeadorCobrancas";
import { chaveDoTeste } from "../src/modules/equipeIa/assinatura";
import { cicloDoMes } from "../src/modules/equipeIa/orcamento";
import { indexarPoliticas } from "../src/modules/equipeIa/conhecimento/busca";
import { sincronizarBaseDeConhecimento } from "../src/modules/equipeIa/conhecimento/base";
import { rodarRotinaDeReposicao } from "../src/modules/reposicao/rotina";

const prisma = new PrismaClient();

const CATEGORIAS = [
  "Eletrônicos",
  "Escritório",
  "Ferramentas",
  "Informática",
  "Papelaria",
];

const PRODUTOS_COUNT = 20;
const KITS_COUNT = 5;
const FORNECEDORES_COUNT = 5;
const ARMAZENS_COUNT = 2;
const PEDIDOS_COUNT = 8;
const SAIDAS_COUNT = 10;
const CONFIRMAR_PEDIDOS = 5;

async function main() {
  console.log("🌱 Iniciando seed do banco de dados...");

  const userEmail = "lfscaffa@gmail.com";
  const userName = "Usuário Teste";
  const userPassword = "teste123";

  let user = await prisma.user.findUnique({
    where: { email: userEmail },
  });

  if (!user) {
    console.log(`👤 Criando usuário de teste: ${userEmail}`);
    const hashedPassword = await hash(userPassword, 10);
    user = await prisma.user.create({
      data: {
        email: userEmail,
        name: userName,
        password: hashedPassword,
      },
    });
  } else {
    console.log(`👤 Usuário já existe: ${userEmail}`);
  }

  const produtoExistente = await prisma.produto.findFirst({ where: { userId: user.id } });
  if (produtoExistente) {
    console.log("↩️  Dados aleatórios de desenvolvimento já existem, pulando para o e2e...");
    await seedE2E();
    console.log("✅ Seed concluído com sucesso!");
    return;
  }

  console.log("🏭 Criando fornecedores...");
  const fornecedores = [];
  for (let i = 1; i <= FORNECEDORES_COUNT; i++) {
    const fornecedor = await prisma.fornecedor.create({
      data: {
        nome: `Fornecedor ${i}`,
        cnpj: `${10000000000000 + i}`,
        inscricaoEstadual: `IE${100000 + i}`,
        contato: `contato@fornecedor${i}.com`,
        endereco: `Rua dos Fornecedores, ${i * 100}`,
        userId: user.id,
      },
    });
    fornecedores.push(fornecedor);
    console.log(`  ✓ Criado fornecedor: ${fornecedor.nome}`);
  }

  console.log("🏪 Criando armazéns...");
  const armazens = [];
  for (let i = 1; i <= ARMAZENS_COUNT; i++) {
    const armazem = await prisma.armazem.create({
      data: {
        nome: `Armazém ${i}`,
        userId: user.id,
      },
    });
    armazens.push(armazem);
    console.log(`  ✓ Criado armazém: ${armazem.nome}`);
  }

  console.log("📦 Criando produtos simples...");
  const produtos = [];
  for (let i = 1; i <= PRODUTOS_COUNT; i++) {
    const categoria = CATEGORIAS[Math.floor(Math.random() * CATEGORIAS.length)];
    const custoMedio = Math.floor(Math.random() * 10000) + 500;
    const produto = await prisma.produto.create({
      data: {
        nome: `${categoria} - Produto ${i}`,
        sku: `SKU-${categoria.substring(0, 3).toUpperCase()}-${1000 + i}`,
        ean: BigInt(`780${i.toString().padStart(10, "0")}`),
        custoMedio: custoMedio,
        isKit: false,
        userId: user.id,
      },
    });
    produtos.push(produto);
    console.log(`  ✓ Criado produto: ${produto.nome} (SKU: ${produto.sku})`);

    for (const armazem of armazens) {
      const quantidade = Math.floor(Math.random() * 100) + 1;
      const estoqueSeguranca = Math.floor(quantidade * 0.2);

      await prisma.estoque.create({
        data: {
          produtoId: produto.id,
          armazemId: armazem.id,
          quantidade: quantidade,
          estoqueSeguranca: estoqueSeguranca,
        },
      });
    }

    const numFornecedores = Math.floor(Math.random() * 3) + 1;
    const fornecedoresSelecionados = shuffleArray([...fornecedores]).slice(
      0,
      numFornecedores
    );

    for (const fornecedor of fornecedoresSelecionados) {
      const preco = Math.floor(custoMedio * (0.8 + Math.random() * 0.4));
      const multiplicador =
        Math.random() < 0.3 ? Math.floor(Math.random() * 5) + 2 : 1;

      await prisma.produtoFornecedor.create({
        data: {
          produtoId: produto.id,
          fornecedorId: fornecedor.id,
          preco: preco,
          multiplicador: multiplicador,
          codigoNF: `NF-${fornecedor.id}-${produto.id}`,
        },
      });
    }
  }

  console.log("🎁 Criando kits...");
  const kits = [];
  for (let i = 1; i <= KITS_COUNT; i++) {
    const categoria = CATEGORIAS[Math.floor(Math.random() * CATEGORIAS.length)];
    const kit = await prisma.produto.create({
      data: {
        nome: `Kit ${categoria} ${i}`,
        sku: `KIT-${categoria.substring(0, 3).toUpperCase()}-${i}`,
        ean: BigInt(`790${i.toString().padStart(10, "0")}`),
        isKit: true,
        userId: user.id,
      },
    });
    kits.push(kit);
    console.log(`  ✓ Criado kit: ${kit.nome} (SKU: ${kit.sku})`);

    const numComponentes = Math.floor(Math.random() * 3) + 2;
    const componentesProdutos = shuffleArray([...produtos]).slice(
      0,
      numComponentes
    );

    for (const produto of componentesProdutos) {
      const quantidade = Math.floor(Math.random() * 3) + 1;
      await prisma.componente.create({
        data: {
          kitId: kit.id,
          produtoId: produto.id,
          quantidade: quantidade,
        },
      });
    }

    for (const armazem of armazens) {
      const quantidade = Math.floor(Math.random() * 30) + 1;
      const estoqueSeguranca = Math.floor(quantidade * 0.2);

      await prisma.estoque.create({
        data: {
          produtoId: kit.id,
          armazemId: armazem.id,
          quantidade: quantidade,
          estoqueSeguranca: estoqueSeguranca,
        },
      });
    }
  }

  console.log("📝 Criando pedidos de compra...");
  const pedidos = [];
  const todosProdutos = [...produtos, ...kits];

  for (let i = 1; i <= PEDIDOS_COUNT; i++) {
    const fornecedor =
      fornecedores[Math.floor(Math.random() * fornecedores.length)];
    const dataPrevista = new Date();
    dataPrevista.setDate(
      dataPrevista.getDate() + Math.floor(Math.random() * 30)
    );

    const pedido = await prisma.pedidoCompra.create({
      data: {
        fornecedorId: fornecedor.id,
        comentarios: `Pedido #${i} - Observações de teste`,
        status: i <= CONFIRMAR_PEDIDOS ? "confirmado" : "pendente",
        dataPrevista: dataPrevista,
        dataConclusao: i <= CONFIRMAR_PEDIDOS ? new Date() : null,
        armazemId: i <= CONFIRMAR_PEDIDOS ? armazens[0].id : null,
        userId: user.id,
      },
    });
    pedidos.push(pedido);
    console.log(`  ✓ Criado pedido: #${pedido.id} (${pedido.status})`);

    const numProdutosPedido = Math.floor(Math.random() * 5) + 1;
    const produtosPedido = shuffleArray([...todosProdutos]).slice(
      0,
      numProdutosPedido
    );

    for (const produto of produtosPedido) {
      const quantidade = Math.floor(Math.random() * 10) + 1;
      const custo = Math.floor(Math.random() * 10000) + 500;
      const multiplicador =
        Math.random() < 0.2 ? Math.floor(Math.random() * 5) + 2 : 1;

      await prisma.pedidoProduto.create({
        data: {
          pedidoId: pedido.id,
          produtoId: produto.id,
          quantidade: quantidade,
          custo: custo,
          multiplicador: multiplicador,
        },
      });

      if (i <= CONFIRMAR_PEDIDOS) {
        const estoqueExistente = await prisma.estoque.findFirst({
          where: {
            produtoId: produto.id,
            armazemId: armazens[0].id,
          },
        });

        if (estoqueExistente) {
          await prisma.estoque.update({
            where: {
              produtoId_armazemId: {
                produtoId: produto.id,
                armazemId: armazens[0].id,
              },
            },
            data: {
              quantidade: {
                increment: quantidade * multiplicador,
              },
            },
          });
        } else {
          await prisma.estoque.create({
            data: {
              produtoId: produto.id,
              armazemId: armazens[0].id,
              quantidade: quantidade * multiplicador,
              estoqueSeguranca: Math.floor(quantidade * multiplicador * 0.2),
            },
          });
        }

        await prisma.produto.update({
          where: { id: produto.id },
          data: { custoMedio: custo },
        });
      }
    }
  }

  console.log("🚚 Criando registros de saída...");
  for (let i = 1; i <= SAIDAS_COUNT; i++) {
    const armazem = armazens[Math.floor(Math.random() * armazens.length)];
    const dataPassada = new Date();
    dataPassada.setDate(dataPassada.getDate() - Math.floor(Math.random() * 30));

    const saida = await prisma.saida.create({
      data: {
        userId: user.id,
        armazemId: armazem.id,
        data: dataPassada,
      },
    });
    console.log(`  ✓ Criada saída: #${saida.id}`);

    const numProdutosSaida = Math.floor(Math.random() * 3) + 1;
    const produtosSaida = shuffleArray([...todosProdutos]).slice(
      0,
      numProdutosSaida
    );

    for (const produto of produtosSaida) {
      const isKit = produto.isKit;

      const estoque = await prisma.estoque.findFirst({
        where: {
          produtoId: produto.id,
          armazemId: armazem.id,
          quantidade: { gt: 0 },
        },
      });

      if (estoque) {
        const quantidadeDisponivel = Math.min(estoque.quantidade, 5);
        const quantidadeSaida = Math.max(
          1,
          Math.floor(Math.random() * quantidadeDisponivel)
        );

        await prisma.detalhesSaida.create({
          data: {
            saidaId: saida.id,
            produtoId: produto.id,
            quantidade: quantidadeSaida,
            isKit: isKit,
          },
        });

        await prisma.estoque.update({
          where: {
            produtoId_armazemId: {
              produtoId: produto.id,
              armazemId: armazem.id,
            },
          },
          data: {
            quantidade: {
              decrement: quantidadeSaida,
            },
          },
        });

        if (isKit) {
          const componentes = await prisma.componente.findMany({
            where: { kitId: produto.id },
            include: { produto: true },
          });

          for (const componente of componentes) {
            const estoqueComponente = await prisma.estoque.findFirst({
              where: {
                produtoId: componente.produtoId,
                armazemId: armazem.id,
              },
            });

            if (estoqueComponente) {
              await prisma.estoque.update({
                where: {
                  produtoId_armazemId: {
                    produtoId: componente.produtoId,
                    armazemId: armazem.id,
                  },
                },
                data: {
                  quantidade: {
                    decrement: quantidadeSaida * componente.quantidade,
                  },
                },
              });
            }
          }
        }
      }
    }
  }

  console.log(
    "⚠️ Configurando alguns produtos com estoque abaixo do limite de segurança..."
  );
  const produtosParaBaixoEstoque = shuffleArray([...produtos]).slice(0, 3);

  for (const produto of produtosParaBaixoEstoque) {
    const armazem = armazens[Math.floor(Math.random() * armazens.length)];

    await prisma.estoque.update({
      where: {
        produtoId_armazemId: {
          produtoId: produto.id,
          armazemId: armazem.id,
        },
      },
      data: {
        quantidade: 2,
        estoqueSeguranca: 10,
      },
    });

    console.log(
      `  ✓ Configurado estoque baixo para: ${produto.nome} no ${armazem.nome}`
    );
  }

  await seedE2E();

  console.log("✅ Seed concluído com sucesso!");
}

async function seedE2E() {
  console.log("🧪 Semeando dados determinísticos para e2e...");

  const email = "e2e@skubo.test";
  const hashed = await hash("e2eteste123", 10);
  const existente = await prisma.user.findUnique({ where: { email } });
  const usuario = existente
    ? await prisma.user.update({ where: { email }, data: { password: hashed, agenteAbrirSozinho: false } })
    : await prisma.user.create({ data: { email, name: "E2E Skubo", password: hashed, agenteAbrirSozinho: false } });

  await prisma.onboardingProgresso.upsert({
    where: { userId: usuario.id },
    update: { tourVisto: true },
    create: { userId: usuario.id, tourVisto: true },
  });

  await prisma.notaOperacao.deleteMany({ where: { contaId: usuario.id } });
  await prisma.quadroTarefas.deleteMany({ where: { contaId: usuario.id } });
  await prisma.etiquetaTarefa.deleteMany({ where: { contaId: usuario.id } });
  await prisma.sequenciaConta.deleteMany({ where: { contaId: usuario.id } });

  await prisma.vendaCanal.deleteMany({ where: { userId: usuario.id } });
  await prisma.cobrancaCanal.deleteMany({ where: { userId: usuario.id } });
  await prisma.produtoMercadoLivre.deleteMany({
    where: { mercadoLivreAccount: { userId: usuario.id } },
  });
  await prisma.estoque.deleteMany({ where: { produto: { userId: usuario.id } } });
  await prisma.componente.deleteMany({ where: { kit: { userId: usuario.id } } });
  await prisma.produto.deleteMany({ where: { userId: usuario.id } });
  await prisma.mercadoLivreAccount.deleteMany({ where: { userId: usuario.id } });
  await prisma.blingAccount.deleteMany({ where: { userId: usuario.id } });

  const armazem = await prisma.armazem.upsert({
    where: { userId_blingDepositoId: { userId: usuario.id, blingDepositoId: "e2e-deposito" } },
    update: {},
    create: { nome: "Depósito E2E", userId: usuario.id, tipo: "LOCAL", blingDepositoId: "e2e-deposito" },
  });

  const produtosSimples = [];
  for (let i = 1; i <= 18; i++) {
    const custoMedio = 1000 + i * 50;
    const produto = await prisma.produto.create({
      data: {
        nome: `E2E Produto ${i}`,
        sku: `E2E-SKU-${i}`,
        ean: BigInt(`789${i.toString().padStart(10, "0")}`),
        custoMedio,
        precoVenda: custoMedio * 2,
        isKit: false,
        ativo: true,
        userId: usuario.id,
      },
    });
    produtosSimples.push(produto);
    await prisma.estoque.create({
      data: { produtoId: produto.id, armazemId: armazem.id, quantidade: 50, estoqueSeguranca: 5 },
    });
  }

  const kits = [];
  for (const [indice, pares] of [[0, 1], [2, 3]].entries()) {
    const [a, b] = pares as unknown as [number, number];
    const kit = await prisma.produto.create({
      data: {
        nome: `E2E Kit Combo ${indice + 1}`,
        sku: `E2E-KIT-${indice + 1}`,
        ean: BigInt(`788${(indice + 1).toString().padStart(10, "0")}`),
        isKit: true,
        ativo: true,
        userId: usuario.id,
      },
    });
    kits.push(kit);
    await prisma.componente.create({
      data: { kitId: kit.id, produtoId: produtosSimples[a].id, quantidade: 2 },
    });
    await prisma.componente.create({
      data: { kitId: kit.id, produtoId: produtosSimples[b].id, quantidade: 1 },
    });
    await prisma.estoque.create({
      data: { produtoId: kit.id, armazemId: armazem.id, quantidade: 10, estoqueSeguranca: 2 },
    });
  }

  const seiHorasDepois = new Date(Date.now() + 6 * 60 * 60 * 1000);
  const mlAccount = await prisma.mercadoLivreAccount.create({
    data: {
      userId: usuario.id,
      mlUserId: "999000111",
      accessToken: "e2e-fake-access-token",
      refreshToken: "e2e-fake-refresh-token",
      expiresAt: seiHorasDepois,
      nickname: "SKUBO_E2E",
      siteId: "MLB",
      isActive: true,
    },
  });

  await prisma.blingAccount.create({
    data: {
      userId: usuario.id,
      accessToken: "e2e-fake-bling-access",
      refreshToken: "e2e-fake-bling-refresh",
      expiresAt: seiHorasDepois,
      isActive: true,
      blingCompanyId: "e2e-company-1",
    },
  });

  for (let i = 0; i < produtosSimples.length; i++) {
    const produto = produtosSimples[i];
    await prisma.produtoMercadoLivre.create({
      data: {
        produtoId: produto.id,
        mercadoLivreAccountId: mlAccount.id,
        mlItemId: `MLB${1000 + i}`,
        mlTitle: produto.nome,
        mlPrice: produto.precoVenda ?? produto.custoMedio ?? 0,
        mlAvailableQuantity: 20,
        mlStatus: "active",
        mlShippingMode: i < 9 ? "fulfillment" : "me2",
        mlTarifaVenda: Math.round((produto.precoVenda ?? 0) * 0.11),
        mlCustoFrete: i < 9 ? 0 : 1200,
        mlSellerSku: produto.sku,
        vinculoConfirmado: true,
      },
    });
  }

  const kit2UnidadesMlItemId = "MLB2000";
  await prisma.produtoMercadoLivre.create({
    data: {
      produtoId: null,
      mercadoLivreAccountId: mlAccount.id,
      mlItemId: kit2UnidadesMlItemId,
      mlTitle: `Kit 2 ${produtosSimples[0].nome}`,
      mlPrice: (produtosSimples[0].precoVenda ?? 0) * 2,
      mlAvailableQuantity: 15,
      mlStatus: "active",
      mlShippingMode: "me2",
      mlSellerSku: produtosSimples[0].sku,
      vinculoConfirmado: false,
      syncStatus: "pending",
    },
  });

  const config = {
    aliquotaImposto: 0,
    modoFaturamento: ModoFaturamento.PRODUTOS,
    regimeTributario: RegimeTributario.SIMPLES,
    usarImpostoEstimado: true,
  };

  const agora = new Date();
  const mesAtualAncora = new Date(agora.getFullYear(), agora.getMonth(), 1, 15, 0, 0);
  const mesAnteriorAncora = new Date(agora.getFullYear(), agora.getMonth() - 1, 1, 15, 0, 0);

  const vendasParaCobranca: Array<{ pedidoExternoId: string; dataVenda: Date; mes: Date }> = [];

  for (let i = 1; i <= 60; i++) {
    const mes = i <= 30 ? mesAtualAncora : mesAnteriorAncora;
    const dia = ((i - 1) % 27) + 1;
    const dataVenda = new Date(mes.getFullYear(), mes.getMonth(), dia, 10 + (i % 8), 30, 0);

    const souKit2Unidades = i % 20 === 0;
    const produtoIndice = (i - 1) % produtosSimples.length;
    const produto = produtosSimples[produtoIndice];

    const anuncioExternoId = souKit2Unidades ? kit2UnidadesMlItemId : `MLB${1000 + produtoIndice}`;
    const quantidade = souKit2Unidades ? 2 : 1;
    const precoUnitario = produto.precoVenda ?? produto.custoMedio ?? 0;
    const faturamentoBruto = precoUnitario * quantidade;
    const tarifaVenda = Math.round(faturamentoBruto * 0.11);
    const freteVendedor = i % 3 === 0 ? 0 : 1200;
    const cmv = souKit2Unidades ? null : (produto.custoMedio ?? 0) * quantidade;
    const pedidoExternoId = `20000000${(1000 + i).toString()}`;

    const vendaParaCalculo = {
      id: "temp",
      pedidoExternoId,
      dataVenda,
      status: StatusVendaCanal.PAGA,
      logistica: souKit2Unidades ? "me2" : produtoIndice < 9 ? "fulfillment" : "me2",
      faturamentoBruto,
      valorEstornado: 0,
      descontoVendedor: 0,
      tarifaVenda,
      freteVendedor,
      freteComprador: 0,
      freteOrigemComprador: OrigemFreteComprador.DESCONHECIDO,
      subsidioFreteMl: 0,
      outrasTarifasMl: 0,
      adsAtribuido: 0,
      cmv,
      outrosCustos: 0,
      valorLiquidoReceber: faturamentoBruto - tarifaVenda - freteVendedor,
      retencaoDividas: 0,
      dataLiberacao: new Date(dataVenda.getTime() + 14 * 24 * 60 * 60 * 1000),
      enriquecidoEm: dataVenda,
      freteOrigem: FreteOrigem.PAGAMENTO_CONFIRMADO,
      faltando: souKit2Unidades ? ["SEM_VINCULO"] : [],
      itens: [],
    };
    const calculado = calcularVenda(vendaParaCalculo, config);

    const venda = await prisma.vendaCanal.create({
      data: {
        userId: usuario.id,
        canal: CanalVenda.MERCADO_LIVRE,
        contaCanalId: mlAccount.id,
        pedidoExternoId,
        dataVenda,
        status: StatusVendaCanal.PAGA,
        logistica: vendaParaCalculo.logistica,
        faturamentoBruto,
        descontoVendedor: 0,
        tarifaVenda,
        freteVendedor,
        freteComprador: 0,
        impostoEstimado: calculado.imposto,
        adsAtribuido: 0,
        cmv,
        outrosCustos: 0,
        margemContribuicao: calculado.margemContribuicao,
        valorLiquidoReceber: vendaParaCalculo.valorLiquidoReceber,
        retencaoDividas: 0,
        completo: !souKit2Unidades,
        faltando: vendaParaCalculo.faltando,
        freteOrigem: FreteOrigem.PAGAMENTO_CONFIRMADO,
        enriquecidoEm: dataVenda,
        atualizadoNoCanalEm: dataVenda,
        dataLiberacao: vendaParaCalculo.dataLiberacao,
      },
    });

    await prisma.vendaCanalItem.create({
      data: {
        vendaId: venda.id,
        produtoId: souKit2Unidades ? null : produto.id,
        sku: produto.sku,
        anuncioExternoId,
        titulo: souKit2Unidades ? `Kit 2 ${produto.nome}` : produto.nome,
        quantidade,
        precoUnitario,
        tarifaVenda,
        freteRateado: freteVendedor,
        custoUnitario: souKit2Unidades ? null : produto.custoMedio,
        margemContribuicao: souKit2Unidades ? null : calculado.margemContribuicao,
      },
    });

    vendasParaCobranca.push({ pedidoExternoId, dataVenda, mes });
  }

  let detalheId = 1;
  for (const mes of [mesAtualAncora, mesAnteriorAncora]) {
    const mesReferencia = `${mes.getFullYear()}-${(mes.getMonth() + 1).toString().padStart(2, "0")}`;
    const vendasDoMes = vendasParaCobranca.filter(
      (v) => v.mes.getFullYear() === mes.getFullYear() && v.mes.getMonth() === mes.getMonth()
    );
    const amostra = vendasDoMes.slice(0, 5);

    const linhas: Array<{ subTipo: string; valor: number; pedidoExternoId: string; data: Date }> = [];
    for (const venda of amostra) {
      linhas.push({ subTipo: "CVVML", valor: 5.5, pedidoExternoId: venda.pedidoExternoId, data: venda.dataVenda });
      linhas.push({ subTipo: "CFFE", valor: 12, pedidoExternoId: venda.pedidoExternoId, data: venda.dataVenda });
      linhas.push({ subTipo: "CVVPRC", valor: 1.2, pedidoExternoId: venda.pedidoExternoId, data: venda.dataVenda });
    }

    for (const linha of linhas) {
      const bruto = {
        charge_info: {
          detail_id: detalheId++,
          detail_amount: linha.valor,
          detail_type: "CHARGE",
          detail_sub_type: linha.subTipo,
          transaction_detail: linha.subTipo,
          creation_date_time: linha.data.toISOString(),
        },
        sales_info: [{ order_id: linha.pedidoExternoId }],
      };
      const normalizada = mapearCobranca(bruto, "BILL");
      if (!normalizada) continue;

      await prisma.cobrancaCanal.create({
        data: {
          userId: usuario.id,
          canal: CanalVenda.MERCADO_LIVRE,
          contaCanalId: mlAccount.id,
          mesReferencia,
          detalheExternoId: normalizada.detalheExternoId,
          tipoExterno: normalizada.tipoExterno,
          tipoNormalizado: normalizada.tipoNormalizado,
          valor: normalizada.valor,
          pedidoExternoId: normalizada.pedidoExternoId,
          anuncioExternoId: normalizada.anuncioExternoId,
          data: normalizada.data,
          coberturaPedido: normalizada.coberturaPedido,
        },
      });
    }
  }

  console.log(`  ✓ Usuário e2e: ${email} / senha: e2eteste123`);
  console.log(`  ✓ ${produtosSimples.length} produtos, ${kits.length} kits, 60 vendas, cobranças de 2 meses`);

  await prepararContaCiclo16(usuario.id, { codigo: "SKU-E2E1", assinatura: "ATIVA" });
  await seedContasCiclo16();
  await seedContasKubo();
  await seedContasNumeros();
  await seedContasEquipe();
  await seedContasPrazos();
  const base = await sincronizarBaseDeConhecimento();
  console.log(`  ✓ Base de conhecimento da equipe: ${base.regrasMl} regras do ML e ${base.baseSkubo} artigos do Skubo`);
}

const PREFERENCIAS_ACEITAS = {
  termosVersao: "2026-11-08",
  privacidadeVersao: "2026-11-08",
  cicloDeVida: true,
  marketingEmail: false,
  marketingWhatsapp: false,
};
const DIA_MS = 24 * 60 * 60 * 1000;

async function prepararContaCiclo16(contaId: string, opcoes: { codigo: string; assinatura: "ATIVA" | "VENCIDA" }) {
  const agora = new Date();
  await prisma.user.update({
    where: { id: contaId },
    data: { emailVerificadoEm: agora, preferencias: PREFERENCIAS_ACEITAS, agenteAbrirSozinho: false, bloqueadoEm: null, sessaoValidaDesde: null },
  });
  const assinatura =
    opcoes.assinatura === "ATIVA"
      ? {
          status: "ACTIVE" as const,
          plan: "MONTHLY" as const,
          trialEndsAt: new Date(agora.getTime() - 30 * DIA_MS),
          currentPeriodStart: agora,
          currentPeriodEnd: new Date(agora.getTime() + 30 * DIA_MS),
          precoContratadoCentavos: 3790,
          configuracaoVersao: 1,
        }
      : {
          status: "TRIALING" as const,
          plan: null,
          trialEndsAt: new Date(agora.getTime() - 5 * DIA_MS),
          currentPeriodStart: null,
          currentPeriodEnd: null,
          precoContratadoCentavos: null,
          configuracaoVersao: null,
        };
  await prisma.subscription.upsert({ where: { userId: contaId }, update: assinatura, create: { userId: contaId, ...assinatura } });
  await prisma.perfilCliente.upsert({
    where: { contaId },
    update: { codigoIndicacao: opcoes.codigo, nomeLoja: "Loja E2E", perfilCompletoEm: agora },
    create: { contaId, codigoIndicacao: opcoes.codigo, nomeLoja: "Loja E2E", perfilCompletoEm: agora, canais: ["MERCADO_LIVRE"] },
  });
}

async function usuarioDeTeste(email: string, nome: string, contaId: string | null = null, role: "ADMIN" | "ESTOQUE" | "VENDAS" = "ADMIN") {
  const senha = await hash("e2eteste123", 10);
  const usuario = await prisma.user.upsert({
    where: { email },
    update: { password: senha, name: nome, contaId, role, agenteAbrirSozinho: false },
    create: { email, name: nome, password: senha, contaId, role, agenteAbrirSozinho: false },
  });
  await prisma.onboardingProgresso.upsert({
    where: { userId: usuario.id },
    update: { tourVisto: true },
    create: { userId: usuario.id, tourVisto: true },
  });
  return usuario;
}

async function seedContasCiclo16() {
  const semIa = await usuarioDeTeste("e2e-sem-ia@skubo.test", "Sem IA E2E");
  await prepararContaCiclo16(semIa.id, { codigo: "SKU-E2E2", assinatura: "ATIVA" });
  await prisma.movimentoCreditoIa.deleteMany({ where: { contaId: semIa.id } });
  await prisma.loteCreditoIa.deleteMany({ where: { contaId: semIa.id } });
  await prisma.compraCreditoIa.deleteMany({ where: { contaId: semIa.id } });

  const vencida = await usuarioDeTeste("e2e-vencida@skubo.test", "Dona Vencida");
  await prepararContaCiclo16(vencida.id, { codigo: "SKU-E2E3", assinatura: "VENCIDA" });
  const membro = await usuarioDeTeste("e2e-membro-vencida@skubo.test", "Membro Vencida", vencida.id, "ESTOQUE");
  await prisma.user.update({ where: { id: membro.id }, data: { emailVerificadoEm: new Date(), preferencias: PREFERENCIAS_ACEITAS, agenteAbrirSozinho: false } });
  await prisma.subscription.deleteMany({ where: { userId: membro.id } });

  const admin = await usuarioDeTeste("e2e-admin@skubo.test", "Admin E2E");
  await prepararContaCiclo16(admin.id, { codigo: "SKU-E2E4", assinatura: "ATIVA" });

  await prisma.emailEnviado.deleteMany({ where: { chaveIdempotencia: { startsWith: "aviso-responsavel:" } } });
  console.log("  ✓ Contas do Ciclo 16: sem IA, vencida (+ membro) e admin");
}

const PROJETOS_E2E = ["desktop-1440x900", "desktop-1366x680", "mobile-390x844"];

async function apagarContaDeTeste(email: string) {
  const existente = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (!existente) return;
  await prisma.pedidoCompra.deleteMany({ where: { userId: existente.id } });
  await prisma.user.deleteMany({ where: { contaId: existente.id } });
  await prisma.user.delete({ where: { id: existente.id } });
}

async function criarLojaDoKubo(email: string, nome: string, prefixo: string, codigo: string) {
  await apagarContaDeTeste(email);
  const dono = await usuarioDeTeste(email, nome);
  await prepararContaCiclo16(dono.id, { codigo, assinatura: "ATIVA" });
  await prisma.configuracaoGeral.create({ data: { userId: dono.id, aliquotaImposto: 0.06 } });
  await respostasDaAbertura(dono.id);
  const adiadoAte = new Date(Date.now() + 30 * DIA_MS);
  await prisma.puloConfiguracao.createMany({
    data: ["conectar-mercado-livre", "conectar-bling"].map((perguntaChave) => ({ contaId: dono.id, perguntaChave, ate: adiadoAte })),
  });
  const garrafa = await prisma.produto.create({
    data: { id: `${prefixo}-a-garrafa`, userId: dono.id, nome: "Garrafa Inox 750ml", sku: "KUBO-GARRAFA", precoVenda: 4990, precoOrigem: "MANUAL" },
  });
  await prisma.produto.create({
    data: {
      id: `${prefixo}-b-copo`,
      userId: dono.id,
      nome: "Copo Térmico 500ml",
      sku: "KUBO-COPO",
      ean: BigInt("7891234567895"),
      custoMedio: 1100,
      custoOrigem: "MANUAL",
      precoVenda: 3990,
      precoOrigem: "MANUAL",
    },
  });
  const tampa = await prisma.produto.create({
    data: { id: `${prefixo}-c-tampa`, userId: dono.id, nome: "Tampa de silicone", sku: "KUBO-TAMPA", custoMedio: 450, custoOrigem: "MANUAL", precoVenda: 1290, precoOrigem: "MANUAL" },
  });
  const distribuidora = await prisma.fornecedor.create({ data: { userId: dono.id, nome: "Distribuidora Exemplo", cnpj: "12.345.678/0001-95" } });
  await prisma.produtoFornecedor.create({
    data: { produtoId: tampa.id, fornecedorId: distribuidora.id, preco: 450, multiplicador: 1, codigoNoFornecedor: "B-200", principal: true, prazoEntregaDias: 7 },
  });
  const atacado = await prisma.fornecedor.create({ data: { userId: dono.id, nome: "Atacado Paulista" } });
  await prisma.pedidoCompra.create({
    data: {
      userId: dono.id,
      fornecedorId: atacado.id,
      status: "confirmado",
      dataConclusao: new Date(Date.now() - 10 * DIA_MS),
      produtos: { create: [{ produtoId: garrafa.id, quantidade: 10, custo: 1800, multiplicador: 1 }] },
    },
  });
  return dono;
}

async function respostasDaAbertura(contaId: string) {
  await prisma.preferenciaLoja.create({ data: { contaId, chave: "notaCompra", valor: { frete: false, ipi: false, st: false } } });
  await prisma.aliquotaMensal.create({ data: { userId: contaId, competencia: competenciaDe(new Date()), aliquota: 0.06, origem: "CONTADOR" } });
}

async function criarLojaDosNumeros(email: string, nome: string, prefixo: string, codigo: string) {
  await apagarContaDeTeste(email);
  const dono = await usuarioDeTeste(email, nome);
  await prepararContaCiclo16(dono.id, { codigo, assinatura: "ATIVA" });
  await prisma.configuracaoGeral.create({
    data: { userId: dono.id, aliquotaImposto: 0.06, modoFaturamento: ModoFaturamento.PRODUTOS, notaIncluiFrete: true },
  });
  await respostasDaAbertura(dono.id);
  const adiadoAte = new Date(Date.now() + 30 * DIA_MS);
  await prisma.puloConfiguracao.createMany({
    data: ["conectar-mercado-livre", "conectar-bling"].map((perguntaChave) => ({ contaId: dono.id, perguntaChave, ate: adiadoAte })),
  });
  const conta = await prisma.mercadoLivreAccount.create({
    data: {
      userId: dono.id,
      mlUserId: `${prefixo}-ml`,
      accessToken: "e2e",
      refreshToken: "e2e",
      expiresAt: new Date(Date.now() + 365 * DIA_MS),
      nickname: `NUMEROS-${prefixo}`,
      siteId: "MLB",
      versaoDadosFinanceiros: 11,
    },
  });
  const armazem = await prisma.armazem.create({ data: { nome: "Depósito", userId: dono.id, tipo: "LOCAL" } });
  const fornecedor = async (nomeFornecedor: string) => prisma.fornecedor.create({ data: { userId: dono.id, nome: nomeFornecedor } });
  const produto = async (chave: string, dados: { nome: string; custoMedio?: number | null; precoVenda?: number; fornecedorId: string; estoque: number; ean?: bigint }) => {
    const criado = await prisma.produto.create({
      data: {
        id: `${prefixo}-${chave}`,
        userId: dono.id,
        nome: dados.nome,
        sku: `${prefixo.toUpperCase()}-${chave.toUpperCase()}`,
        custoMedio: dados.custoMedio ?? null,
        custoOrigem: dados.custoMedio ? "MANUAL" : null,
        precoVenda: dados.precoVenda ?? null,
        ean: dados.ean ?? null,
      },
    });
    await prisma.produtoFornecedor.create({ data: { produtoId: criado.id, fornecedorId: dados.fornecedorId, preco: 0, multiplicador: 1, principal: true, prazoEntregaDias: 7 } });
    await prisma.estoque.create({ data: { produtoId: criado.id, armazemId: armazem.id, quantidade: dados.estoque, estoqueSeguranca: 2 } });
    return criado;
  };
  const anuncio = async (produtoId: string, mlItemId: string, preco: number) =>
    prisma.produtoMercadoLivre.create({
      data: {
        produtoId,
        mercadoLivreAccountId: conta.id,
        mlItemId,
        mlTitle: mlItemId,
        mlPrice: preco,
        mlAvailableQuantity: 10,
        mlStatus: "active",
        mlTarifaVenda: Math.round(preco * 0.12),
        mlCustoFrete: 0,
        mlFreeShipping: false,
        mlCustosAtualizadosEm: new Date(),
      },
    });

  const copo = await produto("copo", { nome: "Copo Barato 300ml", custoMedio: 2500, precoVenda: 4990, fornecedorId: (await fornecedor("Fornecedor do Copo")).id, estoque: 40, ean: BigInt("7890000000017") });
  await anuncio(copo.id, `MLB${prefixo.replace(/\D/g, "")}01`, 4990);
  const garrafa = await produto("garrafa", { nome: "Garrafa que vai sair", custoMedio: 1500, precoVenda: 3990, fornecedorId: (await fornecedor("Fornecedor da Garrafa")).id, estoque: 0 });
  await anuncio(garrafa.id, `MLB${prefixo.replace(/\D/g, "")}02`, 3990);
  const lote = await fornecedor("Distribuidora Lote");
  for (const chave of ["lote1", "lote2", "lote3"]) await produto(chave, { nome: `Pote ${chave.slice(-1)} da Lote`, fornecedorId: lote.id, estoque: 5 });

  const agora = new Date();
  const ontem = new Date(agora.getTime() - DIA_MS);
  const venda = async (pedido: string, produtoVendido: { id: string; nome: string }, mlItemId: string, preco: number, custo: number, freteComprador: number, quando: Date) =>
    prisma.vendaCanal.create({
      data: {
        userId: dono.id,
        canal: CanalVenda.MERCADO_LIVRE,
        contaCanalId: conta.id,
        pedidoExternoId: pedido,
        dataVenda: quando,
        status: StatusVendaCanal.PAGA,
        logistica: "cross_docking",
        faturamentoBruto: preco,
        descontoVendedor: 0,
        tarifaVenda: Math.round(preco * 0.2453),
        freteVendedor: 0,
        freteComprador,
        freteOrigemComprador: OrigemFreteComprador.CUSTOS_ENVIO,
        freteOrigem: FreteOrigem.CUSTO_ENVIO_CANAL,
        freteConfianca: "CONFIRMADO",
        impostoEstimado: 0,
        adsAtribuido: 0,
        cmv: custo,
        enriquecidoEm: quando,
        atualizadoNoCanalEm: quando,
        itens: {
          create: {
            produtoId: produtoVendido.id,
            anuncioExternoId: mlItemId,
            titulo: produtoVendido.nome,
            quantidade: 1,
            precoUnitario: preco,
            tarifaVenda: Math.round(preco * 0.2453),
            freteRateado: 0,
            custoUnitario: custo,
          },
        },
      },
    });
  const mlCopo = `MLB${prefixo.replace(/\D/g, "")}01`;
  const mlGarrafa = `MLB${prefixo.replace(/\D/g, "")}02`;
  await venda(`${prefixo}-900001`, copo, mlCopo, 4990, 2500, 1995, new Date(agora.getTime() - 60 * 60 * 1000));
  for (let i = 0; i < 6; i++) await venda(`${prefixo}-9001${i}`, garrafa, mlGarrafa, 3990, 1500, 0, new Date(agora.getTime() - (i + 2) * DIA_MS));
  await prisma.campanhaAds.create({
    data: { userId: dono.id, contaCanalId: conta.id, idExterno: `${prefixo}-camp`, nome: "Campanha do copo", status: "active", strategy: "PROFITABILITY", roasAlvo: 2 },
  });
  await prisma.gastoAdsCanal.create({
    data: {
      userId: dono.id,
      canal: CanalVenda.MERCADO_LIVRE,
      contaCanalId: conta.id,
      dia: new Date(ontem.getFullYear(), ontem.getMonth(), ontem.getDate()),
      campanhaExternaId: `${prefixo}-camp`,
      anuncioExternoId: mlCopo,
      produtoId: copo.id,
      custo: 900,
      valorDireto: 3000,
      vendasDiretas: 1,
    },
  });
  return dono;
}

async function seedContasNumeros() {
  for (const [indice, projeto] of PROJETOS_E2E.entries()) {
    await criarLojaDosNumeros(`e2e-numeros-${projeto}@skubo.test`, `Loja Números ${indice + 1}`, `num${indice + 1}`, `SKU-NUM${indice + 1}`);
  }
  console.log("  ✓ Contas do Ciclo 19 (números certos): uma por tamanho de tela");
}

async function seedContasKubo() {
  for (const [indice, projeto] of PROJETOS_E2E.entries()) {
    const dono = await criarLojaDoKubo(`e2e-kubo-${projeto}@skubo.test`, `Loja Kubo ${indice + 1}`, `e2e-kubo-${indice + 1}`, `SKU-KUBO${indice + 1}`);
    await prisma.user.update({ where: { id: dono.id }, data: { agenteAbrirSozinho: true } });
    const vendas = await usuarioDeTeste(`e2e-kubo-vendas-${projeto}@skubo.test`, `Vendas Kubo ${indice + 1}`, dono.id, "VENDAS");
    await prisma.user.update({ where: { id: vendas.id }, data: { emailVerificadoEm: new Date(), preferencias: PREFERENCIAS_ACEITAS } });
  }
  await criarLojaDoKubo("e2e-kubo-teste@skubo.test", "Loja Kubo Teste", "e2e-kubo-t", "SKU-KUBOT");
  console.log("  ✓ Contas do Kubo: uma por tamanho de tela (+ membro de vendas) e uma para o teste do admin");
}

async function apagarDadosDaEquipe(email: string, prefixo: string) {
  const existente = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  const contaId = existente?.id ?? "";
  await prisma.perguntaMl.deleteMany({ where: { OR: [{ contaId }, { mercadoLivreAccountId: `${prefixo}-ml` }] } });
  await prisma.conversaMl.deleteMany({ where: { OR: [{ contaId }, { mercadoLivreAccountId: `${prefixo}-ml` }] } });
  await prisma.reclamacaoMl.deleteMany({ where: { OR: [{ contaId }, { mercadoLivreAccountId: `${prefixo}-ml` }] } });
  if (!existente) return;
  await prisma.execucaoMl.deleteMany({ where: { contaId } });
  await prisma.propostaEquipeIa.deleteMany({ where: { contaId } });
  await prisma.trabalhoEquipeIa.deleteMany({ where: { contaId } });
  await prisma.eventoEquipeIa.deleteMany({ where: { contaId } });
  await prisma.ordemEquipeIa.deleteMany({ where: { contaId } });
  await prisma.aprendizadoLoja.deleteMany({ where: { contaId } });
  await prisma.agenteLoja.deleteMany({ where: { contaId } });
  await prisma.configuracaoEquipeIa.deleteMany({ where: { contaId } });
  await prisma.reservaOrcamentoIa.deleteMany({ where: { contaId } });
  await prisma.orcamentoIaConta.deleteMany({ where: { contaId } });
  await prisma.movimentoCreditoIa.deleteMany({ where: { contaId } });
  await prisma.loteCreditoIa.deleteMany({ where: { contaId } });
  await prisma.assinaturaEquipeIa.deleteMany({ where: { contaId } });
  await prisma.pedidoImplantacao.deleteMany({ where: { contaId } });
  await prisma.pagamentoPlataforma.deleteMany({ where: { contaId, tipo: "EQUIPE_IA" } });
  await prisma.passoRastro.deleteMany({ where: { contaId } });
  await prisma.pedidoEntreAgentes.deleteMany({ where: { contaId } });
  await prisma.sinalLoja.deleteMany({ where: { contaId } });
  await prisma.rotinaAgente.deleteMany({ where: { contaId } });
  await prisma.resumoDiarioEquipe.deleteMany({ where: { contaId } });
  await prisma.documentoConhecimento.deleteMany({ where: { contaId } });
  await prisma.politicaLoja.deleteMany({ where: { contaId } });
}

async function gastarCreditosDeGraca(contaId: string) {
  const agora = new Date();
  const ciclo = cicloDoMes(agora);
  await prisma.loteCreditoIa.createMany({
    data: [
      { contaId, origem: "TESTE", quantidadeInicial: 60, quantidadeRestante: 0, validoAte: new Date(agora.getTime() - DIA_MS), chaveIdempotencia: chaveDoTeste(contaId), descricao: "Teste grátis já usado (e2e)" },
      { contaId, origem: "PLANO", quantidadeInicial: 30, quantidadeRestante: 0, validoAte: ciclo.fim, chaveIdempotencia: `equipe-incluido:${contaId}:${ciclo.chave}`, descricao: "Créditos do mês já usados (e2e)" },
    ],
  });
}

async function criarLojaDaEquipe(email: string, nome: string, prefixo: string, codigo: string, opcoes: { ligada: boolean; creditos: number; semCredito?: boolean }) {
  await apagarDadosDaEquipe(email, prefixo);
  await apagarContaDeTeste(email);
  const dono = await usuarioDeTeste(email, nome);
  await prepararContaCiclo16(dono.id, { codigo, assinatura: "ATIVA" });
  await prisma.configuracaoGeral.create({ data: { userId: dono.id, aliquotaImposto: 0.06, nomeLoja: nome } });
  const conta = await prisma.mercadoLivreAccount.create({
    data: { id: `${prefixo}-ml`, userId: dono.id, mlUserId: `${prefixo}-vendedor`, accessToken: "falso", refreshToken: "falso", expiresAt: new Date("2030-01-01"), nickname: nome.toUpperCase().replace(/\s+/g, "_"), siteId: "MLB" },
  });
  const anuncios = [
    { mlItemId: `MLB${prefixo.replace(/\D/g, "")}01`, mlTitle: "Garrafa térmica inox 1 litro", mlPrice: 7990, mlAvailableQuantity: 14 },
    { mlItemId: `MLB${prefixo.replace(/\D/g, "")}02`, mlTitle: "Luminária de mesa LED", mlPrice: 8990, mlAvailableQuantity: 8 },
  ];
  for (const anuncio of anuncios) await prisma.produtoMercadoLivre.create({ data: { mercadoLivreAccountId: conta.id, mlStatus: "active", ...anuncio } });
  const apagarEm = new Date(Date.now() + 90 * DIA_MS);
  const perguntas = [
    { id: "1", item: anuncios[0].mlItemId, texto: "Ela mantém o café quente por quanto tempo?" },
    { id: "2", item: anuncios[1].mlItemId, texto: "Tem estoque?" },
  ];
  for (const pergunta of perguntas) {
    await prisma.perguntaMl.create({
      data: {
        contaId: dono.id,
        mercadoLivreAccountId: conta.id,
        mlQuestionId: `${prefixo.replace(/\D/g, "")}000${pergunta.id}`,
        mlItemId: pergunta.item,
        compradorId: "comprador-e2e",
        texto: pergunta.texto,
        status: "UNANSWERED",
        criadaNoMlEm: new Date(Date.now() - 20 * 60_000),
        textoApagarEm: apagarEm,
      },
    });
  }
  await prisma.perguntaMl.create({
    data: {
      contaId: dono.id,
      mercadoLivreAccountId: conta.id,
      mlQuestionId: `${prefixo.replace(/\D/g, "")}0009`,
      mlItemId: anuncios[0].mlItemId,
      compradorId: "comprador-e2e-2",
      texto: "Vem com caixa?",
      resposta: "Vem sim, na caixa original.",
      status: "ANSWERED",
      criadaNoMlEm: new Date(Date.now() - 3 * DIA_MS),
      respondidaEm: new Date(Date.now() - 3 * DIA_MS + 30 * 60_000),
      textoApagarEm: apagarEm,
    },
  });
  if (opcoes.ligada) {
    await prisma.configuracaoEquipeIa.create({
      data: { contaId: dono.id, ligada: true, termosVersao: "e2e", termosAceitosPor: dono.id, termosAceitosEm: new Date(), primeiraVisitaEm: opcoes.semCredito ? new Date() : null },
    });
    await prisma.agenteLoja.create({ data: { contaId: dono.id, agente: "nina", ligado: true, nivel: "SUGERE", ligadoEm: new Date() } });
  }
  await prisma.politicaLoja.createMany({
    data: [
      { contaId: dono.id, tipo: "TROCA", texto: "Aceitamos troca ou devolução em até 7 dias corridos depois do recebimento, com o produto na embalagem original." },
      { contaId: dono.id, tipo: "GARANTIA", texto: "Garantia de 90 dias contra defeito de fabricação, pelo próprio Mercado Livre." },
      { contaId: dono.id, tipo: "NOTA_FISCAL", texto: "Todas as vendas saem com nota fiscal." },
    ],
  });
  await indexarPoliticas(dono.id);
  if (!opcoes.semCredito) await prepararCaioEBeto(dono.id, conta.id, prefixo, anuncios[0].mlItemId);
  if (opcoes.semCredito) await gastarCreditosDeGraca(dono.id);
  if (opcoes.creditos > 0) {
    await prisma.loteCreditoIa.create({
      data: { contaId: dono.id, origem: "COMPRA", quantidadeInicial: opcoes.creditos, quantidadeRestante: opcoes.creditos, validoAte: new Date(Date.now() + 30 * DIA_MS), chaveIdempotencia: `seed-equipe:${dono.id}`, descricao: "Créditos de teste do e2e" },
    });
  }
  return dono;
}

async function prepararCaioEBeto(contaId: string, contaMlId: string, prefixo: string, mlItemId: string) {
  const fornecedor = await prisma.fornecedor.create({ data: { userId: contaId, nome: "Aurora Importados" } });
  const sku = `${prefixo.toUpperCase()}-GARRAFA`;
  const produto = await prisma.produto.create({
    data: { userId: contaId, nome: "Garrafa térmica inox", sku, custoMedio: 3120, custoOrigem: "MANUAL", fornecedores: { create: { fornecedorId: fornecedor.id, principal: true, preco: 3120, multiplicador: 1 } } },
  });
  await prisma.produtoMercadoLivre.updateMany({ where: { mercadoLivreAccountId: contaMlId, mlItemId }, data: { produtoId: produto.id } });
  const trabalhoDoBeto = await prisma.trabalhoEquipeIa.create({
    data: { contaId, agente: "beto", tipo: "estoque_e_full", origem: "ROTINA", chaveIdempotencia: `seed-beto-${prefixo}`, titulo: "Conferir estoque, Full e compras", status: "ESPERANDO_PESSOA" },
  });
  await prisma.propostaEquipeIa.create({
    data: {
      contaId,
      trabalhoId: trabalhoDoBeto.id,
      agente: "beto",
      tipoAcao: "RASCUNHO_PEDIDO_COMPRA",
      titulo: "Comprar Garrafa térmica inox de Aurora Importados",
      depois: { texto: "Rascunho de pedido de compra para Aurora Importados: Garrafa térmica inox: 40 caixas (40 un.).", fornecedorId: fornecedor.id, fornecedorNome: "Aurora Importados", itens: [{ produtoId: produto.id, nome: "Garrafa térmica inox", sku, caixas: 40, unidades: 40 }] },
      memoria: [{ rotulo: `Garrafa térmica inox (${sku})`, valor: "40 cx, acaba em 3 dias" }],
      motivo: "Garrafa térmica inox acaba em 3 dias e o fornecedor leva 12 dias para entregar.",
      risco: "Nada é enviado ao fornecedor. O rascunho fica em Pedidos de compra para você conferir e mandar.",
      referenciaTipo: "FORNECEDOR",
      referenciaId: fornecedor.id,
    },
  });
  const claimId = `${prefixo.replace(/\D/g, "")}7770`;
  const prazo = new Date(Date.now() + 20 * 60 * 60 * 1000).toISOString();
  const reclamacao = await prisma.reclamacaoMl.create({
    data: {
      contaId,
      mercadoLivreAccountId: contaMlId,
      claimId,
      pedidoId: `2000${claimId}`,
      status: "opened",
      motivo: "PDD9939",
      prazoEm: new Date(prazo),
      dados: {
        bruto: {
          id: claimId,
          resource: "order",
          resource_id: `2000${claimId}`,
          status: "opened",
          stage: "claim",
          reason_id: "PDD9939",
          date_created: new Date().toISOString(),
          players: [
            { role: "complainant", type: "buyer", user_id: 111, available_actions: [] },
            { role: "respondent", type: "seller", user_id: 999, available_actions: [{ action: "send_message_to_complainant", due_date: prazo, mandatory: true }] },
          ],
        },
        mensagens: [{ sender_role: "complainant", message: "A garrafa chegou amassada.", date_created: new Date().toISOString() }],
        resolucoes: [{ player_role: "complainant", expected_resolution: "change_product" }],
        produtoId: produto.id,
        produtoNome: "Garrafa térmica inox",
        mlItemId,
      },
      textoApagarEm: new Date(Date.now() + 90 * DIA_MS),
    },
  });
  await prisma.trabalhoEquipeIa.create({
    data: { contaId, agente: "caio", tipo: "dossie_reclamacao", origem: "AVISO_ML", chaveIdempotencia: `seed-caio-${prefixo}`, titulo: `Reclamação do pedido 2000${claimId}`, status: "NA_FILA", faixa: "URGENTE", prioridade: 9, referenciaTipo: "RECLAMACAO_ML", referenciaId: reclamacao.id },
  });
}

async function seedContasEquipe() {
  for (const [indice, projeto] of PROJETOS_E2E.entries()) {
    const dono = await criarLojaDaEquipe(`e2e-equipe-${projeto}@skubo.test`, `Aurora Casa ${indice + 1}`, `eq${indice + 1}`, `SKU-EQ${indice + 1}`, { ligada: false, creditos: 0 });
    const vendas = await usuarioDeTeste(`e2e-equipe-vendas-${projeto}@skubo.test`, `Vendas Equipe ${indice + 1}`, dono.id, "VENDAS");
    await prisma.user.update({ where: { id: vendas.id }, data: { emailVerificadoEm: new Date(), preferencias: PREFERENCIAS_ACEITAS } });
    await criarLojaDaEquipe(`e2e-equipe-sem-credito-${projeto}@skubo.test`, `Pinho Norte ${indice + 1}`, `eqs${indice + 1}`, `SKU-EQS${indice + 1}`, { ligada: true, creditos: 0, semCredito: true });
  }
  console.log("  ✓ Contas da Equipe IA: uma por tamanho de tela (+ membro de vendas) e uma sem crédito");
}

async function criarLojaDosPrazos(email: string, nome: string, prefixo: string, codigo: string) {
  await apagarContaDeTeste(email);
  const dono = await usuarioDeTeste(email, nome);
  await prepararContaCiclo16(dono.id, { codigo, assinatura: "ATIVA" });
  await prisma.configuracaoGeral.create({ data: { userId: dono.id, aliquotaImposto: 0.06 } });
  await respostasDaAbertura(dono.id);
  const adiadoAte = new Date(Date.now() + 30 * DIA_MS);
  await prisma.puloConfiguracao.createMany({
    data: ["conectar-mercado-livre", "conectar-bling"].map((perguntaChave) => ({ contaId: dono.id, perguntaChave, ate: adiadoAte })),
  });
  const conta = await prisma.mercadoLivreAccount.create({
    data: { id: `${prefixo}-ml`, userId: dono.id, mlUserId: `${prefixo}-vendedor`, accessToken: "e2e", refreshToken: "e2e", expiresAt: new Date(Date.now() + 365 * DIA_MS), nickname: `PRAZOS-${prefixo.toUpperCase()}`, siteId: "MLB", versaoDadosFinanceiros: 11 },
  });
  const armazem = await prisma.armazem.create({ data: { nome: "Galpão", userId: dono.id, tipo: "LOCAL" } });
  const fornecedor = await prisma.fornecedor.create({ data: { userId: dono.id, nome: "Aurora Importados" } });
  const antigo = new Date(Date.now() - 400 * DIA_MS);
  const produto = async (chave: string, nomeProduto: string, estoque: number) => {
    const criado = await prisma.produto.create({
      data: { id: `${prefixo}-${chave}`, userId: dono.id, nome: nomeProduto, sku: `${prefixo.toUpperCase()}-${chave.toUpperCase()}`, custoMedio: 2000, custoOrigem: "MANUAL", precoVenda: 5000, createdAt: antigo },
    });
    await prisma.estoque.create({ data: { produtoId: criado.id, armazemId: armazem.id, quantidade: estoque } });
    await prisma.stockReplenishmentConfig.create({ data: { userId: dono.id, produtoId: criado.id, analysisPeriodDays: 30, safetyStock: 10 } });
    return criado;
  };
  const anuncio = async (produtoId: string, mlItemId: string, full: number | null) =>
    prisma.produtoMercadoLivre.create({
      data: {
        produtoId,
        mercadoLivreAccountId: conta.id,
        mlItemId,
        mlTitle: mlItemId,
        mlPrice: 5000,
        mlAvailableQuantity: 10,
        mlStatus: "active",
        mlTarifaVenda: 600,
        mlCustoFrete: 0,
        mlLogisticType: full === null ? "cross_docking" : "fulfillment",
        mlInventoryId: full === null ? null : `INV-${prefixo.toUpperCase()}`,
        mlFullDisponivel: full,
        mlFullEmTransito: full === null ? null : 0,
        mlFullIndisponivel: full === null ? null : 0,
      },
    });
  const venda = async (produtoId: string, chave: string, quantidade: number, logistica: string) =>
    prisma.vendaCanal.create({
      data: {
        userId: dono.id,
        canal: CanalVenda.MERCADO_LIVRE,
        contaCanalId: conta.id,
        pedidoExternoId: `${prefixo}-${chave}`,
        dataVenda: new Date(Date.now() - 5 * DIA_MS),
        status: StatusVendaCanal.PAGA,
        logistica,
        faturamentoBruto: 5000 * quantidade,
        descontoVendedor: 0,
        tarifaVenda: 600 * quantidade,
        freteComprador: 0,
        impostoEstimado: 0,
        adsAtribuido: 0,
        atualizadoNoCanalEm: new Date(),
        itens: { create: { produtoId, anuncioExternoId: `MLB-${prefixo}-${chave}`, titulo: chave, quantidade, precoUnitario: 5000, tarifaVenda: 600 } },
      },
    });

  const garrafa = await produto("garrafa", "Garrafa térmica do Full", 1000);
  await anuncio(garrafa.id, `MLB${prefixo.toUpperCase()}FULL`, 150);
  await venda(garrafa.id, "venda-full", 360, "fulfillment");

  const caneca = await produto("caneca", "Caneca do galpão", 100);
  await prisma.produtoFornecedor.create({ data: { produtoId: caneca.id, fornecedorId: fornecedor.id, preco: 20000, multiplicador: 10, principal: true, prazoEntregaDias: 7 } });
  await anuncio(caneca.id, `MLB${prefixo.toUpperCase()}GALPAO`, null);
  await venda(caneca.id, "venda-galpao", 300, "cross_docking");

  await rodarRotinaDeReposicao(dono.id, new Date());
  return dono;
}

async function seedContasPrazos() {
  for (const [indice, projeto] of PROJETOS_E2E.entries()) {
    await criarLojaDosPrazos(`e2e-prazos-${projeto}@skubo.test`, `Loja Prazos ${indice + 1}`, `prz${indice + 1}`, `SKU-PRZ${indice + 1}`);
  }
  console.log("  ✓ Contas da data limite: uma por tamanho de tela, com o quadro Reposição e envios");
}

function shuffleArray<T>(array: T[]): T[] {
  const newArray = [...array];
  for (let i = newArray.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [newArray[i], newArray[j]] = [newArray[j], newArray[i]];
  }
  return newArray;
}

main()
  .catch((e) => {
    console.error("❌ Erro durante o seed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
