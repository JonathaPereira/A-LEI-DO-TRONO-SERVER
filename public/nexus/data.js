(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NexusData = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DATA = {
  "CLASSES": [
    {
      "id": "igneo",
      "name": "Ígneo",
      "color": "#ed785a",
      "soft": "#341c1c",
      "icon": "flame",
      "verb": "Queima",
      "description": "Queimadura e crítico (+5 pontos de chance). Tanques e suportes refletem 10% do dano direto à vida.",
      "index": 0,
      "strongAgainst": "natural",
      "weakAgainst": "lumi"
    },
    {
      "id": "natural",
      "name": "Natural",
      "color": "#8cba7a",
      "soft": "#1e2b22",
      "icon": "leaf",
      "verb": "Regenera",
      "description": "Cura, sangramento e controle de estados. Sementes sustentam atacantes de qualquer afinidade.",
      "index": 1,
      "strongAgainst": "tecnico",
      "weakAgainst": "igneo"
    },
    {
      "id": "tecnico",
      "name": "Técnico",
      "color": "#6cbae0",
      "soft": "#1a2935",
      "icon": "gear",
      "verb": "Rompe",
      "description": "Escudos, ataque e defesa fortalecidos. Protege aliados e expõe as defesas do rival.",
      "index": 2,
      "strongAgainst": "arcano",
      "weakAgainst": "natural"
    },
    {
      "id": "arcano",
      "name": "Arcano",
      "color": "#a99ae5",
      "soft": "#28223c",
      "icon": "spark",
      "verb": "Amplifica",
      "description": "Área, manipulação de aflições e égides elementais. Ignora 25% da defesa nos golpes diretos.",
      "index": 3,
      "strongAgainst": "sombrio",
      "weakAgainst": "tecnico"
    },
    {
      "id": "sombrio",
      "name": "Sombrio",
      "color": "#c180cb",
      "soft": "#301e35",
      "icon": "moon",
      "verb": "Drena",
      "description": "Roubo de vida (15% do dano direto à vida), marcas que drenam e explosão em um alvo.",
      "index": 4,
      "strongAgainst": "lumi",
      "weakAgainst": "arcano"
    },
    {
      "id": "lumi",
      "name": "Lumi",
      "color": "#e5c77c",
      "soft": "#322d1d",
      "icon": "sun",
      "verb": "Purifica",
      "description": "Proteção e renovação. Dissipa efeitos negativos e cura a equipe.",
      "index": 5,
      "strongAgainst": "igneo",
      "weakAgainst": "sombrio"
    }
  ],
  "HEROES": [
    {
      "id": "veyra",
      "name": "Veyra",
      "classId": "igneo",
      "role": "Dano",
      "title": "Duelista da aurora",
      "gender": "F",
      "lore": "Sua dança mantém acesas as últimas luzes de uma cidade perdida.",
      "origin": "Distritos da Aurora",
      "calling": "Encontrar quem apagou a cidade que jurou proteger.",
      "story": "Veyra aprendeu a lutar nos telhados iluminados pelas fornalhas de sua cidade. Quando o Farol falhou, uma manhã inteira desapareceu da memória dos moradores; sua irmã estava entre os nomes esquecidos. Ela guarda pequenas brasas em duas lâminas porque o calor é a única lembrança que não se apaga. Sua dança parece impaciente, mas cada passo repete um caminho de volta para casa.",
      "connection": "Reconheceu nas chamas do núcleo o mesmo brilho que precedeu o desaparecimento. Rhazen conhece essa energia e evita explicar de onde ela veio.",
      "quote": "Se restar uma faísca, ainda existe caminho.",
      "identity": "Duelista que detona brasas",
      "synergy": "Cindra e Rhazen preparam queimadura; Nima oferece sangramento. Veyra consome uma dessas aberturas para antecipar dano.",
      "hp": 1015,
      "attack": 251,
      "defense": 78,
      "speed": 112,
      "weapon": "dual",
      "animation": "sweep",
      "basic": {
        "id": "basic",
        "name": "Lâminas do alvorecer",
        "kind": "damage",
        "power": 1,
        "cost": 0,
        "cooldown": 0,
        "description": "Golpe direto de 100% do ataque. Recupera 24 de energia."
      },
      "skill": {
        "id": "skill",
        "name": "Dança das brasas",
        "kind": "damage",
        "power": 1.55,
        "cost": 30,
        "cooldown": 2,
        "description": "155% do ataque. Contra queimadura ou sangramento: +40% e consome apenas uma dessas aflições.",
        "combo": {
          "statuses": [
            "burn",
            "bleed"
          ],
          "multiplier": 1.4,
          "consume": true
        }
      },
      "ultimate": {
        "id": "ultimate",
        "name": "Sol partido",
        "kind": "aoe",
        "power": 1.75,
        "cost": 80,
        "cooldown": 0,
        "description": "175% do ataque a todos. Contra queimadura: +30% e consome o efeito.",
        "combo": {
          "status": "burn",
          "multiplier": 1.3,
          "consume": true
        }
      },
      "lines": {
        "select": "Vamos acender essa luta.",
        "skill": "Dancem com as brasas!",
        "ultimate": "Até o sol vai se partir!",
        "victory": "A última chama é nossa."
      }
    },
    {
      "id": "rhazen",
      "name": "Rhazen",
      "classId": "igneo",
      "role": "Tanque",
      "title": "Guardião da fornalha",
      "gender": "M",
      "lore": "Carrega uma fornalha antiga onde antes havia um coração.",
      "origin": "Fornalhas de Baixo",
      "calling": "Impedir que outra pessoa pague o preço de sua invenção.",
      "story": "Rhazen ajudou a construir as primeiras câmaras térmicas do Farol. Durante uma falha de contenção, substituiu o próprio coração por uma fornalha portátil para manter vivos os trabalhadores presos. Salvou dezenas, mas perdeu os registros do acidente. Sua armadura pesada não esconde uma máquina sem sentimentos: abriga alguém que lembra o nome de cada pessoa que não conseguiu alcançar.",
      "connection": "Foi seu projeto que permitiu ao núcleo transformar calor em ressonância. Cindra encontrou alterações posteriores que ele nunca autorizou.",
      "quote": "Atrás de mim. Desta vez, todos saem.",
      "identity": "Fornalha que pune quem atravessa sua defesa",
      "synergy": "Reflete parte do dano à vida e devolve queimadura; Veyra e Torv aproveitam as brasas.",
      "hp": 1390,
      "attack": 194,
      "defense": 116,
      "speed": 69,
      "weapon": "hammer",
      "animation": "crater",
      "basic": {
        "id": "basic",
        "name": "Martelo da fornalha",
        "kind": "damage",
        "power": 0.8,
        "cost": 0,
        "cooldown": 0,
        "description": "80% do ataque e ganha escudo de 2% da própria vida máxima. Recupera 24 de energia. Cada aplicação dura 2 rodadas globais; camadas somam até 25% da vida, com expiração independente.",
        "secondary": {
          "kind": "shield",
          "target": "actor",
          "power": 0.02
        }
      },
      "skill": {
        "id": "skill",
        "name": "Coração de ferro",
        "kind": "shield",
        "power": 0.16,
        "effect": "mirror",
        "cost": 30,
        "cooldown": 2,
        "description": "Escudo próprio de 16%, Espelho e Brasa reativa por 2 turnos. Reflete 30% do dano à vida (10% ígneo +20% do Espelho) e queima quem o atingir. Cada aplicação dura 2 rodadas globais; camadas somam até 25% da vida, com expiração independente.",
        "self": true,
        "extraEffect": "emberguard"
      },
      "ultimate": {
        "id": "ultimate",
        "name": "Queda da fornalha",
        "kind": "aoe",
        "power": 1.1,
        "effect": "burn",
        "cost": 80,
        "cooldown": 0,
        "description": "110% do ataque em área, queimadura por 2 turnos e escudo próprio de 8%. Cada aplicação dura 2 rodadas globais; camadas somam até 25% da vida, com expiração independente.",
        "secondary": {
          "kind": "shield",
          "target": "actor",
          "power": 0.08
        }
      },
      "lines": {
        "select": "Fiquem atrás de mim.",
        "skill": "Meu coração é uma fornalha.",
        "ultimate": "Sintam o peso da fornalha!",
        "victory": "Nossa linha não cedeu."
      }
    },
    {
      "id": "cindra",
      "name": "Cindra",
      "classId": "igneo",
      "role": "Suporte",
      "title": "Artilheira de cinzas",
      "gender": "F",
      "lore": "Conta histórias desenhando constelações com flechas em chamas.",
      "origin": "Oficinas do Horizonte",
      "calling": "Provar que os sistemas do Farol foram sabotados.",
      "story": "Cindra era responsável pelos sinais de emergência que ligavam os bairros ao Farol. Na noite do silêncio, suas torres transmitiram uma falsa mensagem de segurança. Acusada de negligência, desmontou o próprio equipamento e encontrou instruções que não havia escrito. Agora leva a investigação para o campo: seus projéteis marcam rotas seguras, distribuem energia e deixam pistas que o inimigo não consegue apagar.",
      "connection": "Trabalha com Vektor para reconstruir a transmissão original. Confia na força de Rhazen, mas exige respostas antes de perdoá-lo.",
      "quote": "Um sinal verdadeiro muda toda a batalha.",
      "identity": "Artilheira que abastece o trio",
      "synergy": "Prepara queimadura para Veyra e fortalece atacantes de qualquer afinidade.",
      "hp": 1100,
      "attack": 189,
      "defense": 86,
      "speed": 102,
      "weapon": "bow",
      "animation": "volley",
      "basic": {
        "id": "basic",
        "name": "Agulhas de brasa",
        "kind": "damage",
        "power": 0.7,
        "cost": 0,
        "cooldown": 0,
        "description": "70% do ataque e queimadura por 2 turnos. Recupera 24 de energia.",
        "effect": "burn"
      },
      "skill": {
        "id": "skill",
        "name": "Sinal escarlate",
        "kind": "shieldAll",
        "power": 0.08,
        "effect": "empower",
        "cost": 30,
        "cooldown": 2,
        "description": "Escudo de 8% da vida máxima e ataque +20% para a equipe por 2 turnos. Cada aplicação dura 2 rodadas globais; camadas somam até 25% da vida, com expiração independente."
      },
      "ultimate": {
        "id": "ultimate",
        "name": "Constelação ardente",
        "kind": "aoe",
        "power": 0.95,
        "effect": "burn",
        "cost": 80,
        "cooldown": 0,
        "description": "95% do ataque em área, queimadura por 2 turnos e +20 de energia para cada aliado.",
        "secondary": {
          "kind": "energy",
          "target": "allies",
          "amount": 20
        }
      },
      "lines": {
        "select": "Eu cubro vocês.",
        "skill": "Sigam o sinal escarlate.",
        "ultimate": "As estrelas também queimam!",
        "victory": "Acertamos em cheio."
      }
    },
    {
      "id": "torv",
      "name": "Torv",
      "classId": "igneo",
      "role": "Dano",
      "title": "Errante vulcânico",
      "gender": "M",
      "lore": "Cada passo seu ecoa nos vulcões adormecidos de Asterion.",
      "origin": "Escarpas da Última Fornalha",
      "calling": "Interromper a extração que transformou sua montanha em combustível.",
      "story": "Torv escutava os vulcões para prever suas erupções. Quando o Farol foi silenciado, as máquinas começaram a retirar o calor das encostas e as aldeias perderam suas fontes. Ele atravessou os túneis com as mãos cobertas de magma e trouxe marcas dos coletores gravadas na pele. Luta buscando a fissura certa: um golpe preciso pode abrir o que uma centena de golpes não alcança.",
      "connection": "Rhazen reconheceu a mesma fornalha nos coletores. Veyra mostra a Torv como poupar o que ainda vive entre as cinzas.",
      "quote": "Até a montanha tem um ponto de ruptura.",
      "identity": "Demolidor que procura golpes críticos",
      "synergy": "Queimadura de Cindra ou Rhazen abre sua janela de crítico; Exposição de aliados facilita a ruptura.",
      "hp": 1062,
      "attack": 235,
      "defense": 86,
      "speed": 88,
      "weapon": "gauntlet",
      "animation": "eruption",
      "basic": {
        "id": "basic",
        "name": "Punho de magma",
        "kind": "damage",
        "power": 0.9,
        "cost": 0,
        "cooldown": 0,
        "description": "90% do ataque e queimadura por 2 turnos. Recupera 24 de energia.",
        "effect": "burn"
      },
      "skill": {
        "id": "skill",
        "name": "Ponto de fusão",
        "kind": "damage",
        "power": 1.4,
        "cost": 30,
        "cooldown": 2,
        "description": "140% do ataque, +35 pontos de chance crítica. Contra queimadura: +15% de dano, sem consumir.",
        "criticalChance": 0.35,
        "combo": {
          "status": "burn",
          "multiplier": 1.15,
          "consume": false
        }
      },
      "ultimate": {
        "id": "ultimate",
        "name": "Ruptura vulcânica",
        "kind": "damage",
        "power": 2.35,
        "effect": "expose",
        "cost": 80,
        "cooldown": 0,
        "description": "235% do ataque em um alvo, +25 pontos de chance crítica e defesa exposta por 2 turnos.",
        "criticalChance": 0.25
      },
      "lines": {
        "select": "Não vou recuar.",
        "skill": "Chegamos ao ponto de fusão!",
        "ultimate": "O chão vai se abrir!",
        "victory": "Ainda tenho fogo nos punhos."
      }
    },
    {
      "id": "sylva",
      "name": "Sylva",
      "classId": "natural",
      "role": "Suporte",
      "title": "Guardiã das sementes",
      "gender": "F",
      "lore": "Protege a última semente capaz de florescer na escuridão.",
      "origin": "Bosques de Vidro",
      "calling": "Devolver ao Farol a vida que ele passou a consumir.",
      "story": "Sylva cultivava os jardins que filtravam a água e a energia do complexo. Para ela, tecnologia e floresta sempre foram partes do mesmo organismo. Quando as raízes começaram a crescer contra a luz, percebeu que o núcleo estava absorvendo lembranças junto com a seiva. Entrou no bosque para ouvir o que ainda restava. Voltou carregando sementes que respondem ao movimento de outros seres vivos, em vez de depender de um sol que não nasce mais.",
      "connection": "Oren a ajudou a retirar sobreviventes do pátio. As raízes reconhecem os dois, mesmo quando são forçadas a atacá-los.",
      "quote": "Toda raiz procura algo que ainda vale proteger.",
      "identity": "Semeadora de cura por agressão",
      "synergy": "Sua Semente cura o próximo aliado que atingir o alvo; combina com tanques e finalizadores.",
      "hp": 1180,
      "attack": 188,
      "defense": 103,
      "speed": 94,
      "weapon": "staff",
      "animation": "bloom",
      "basic": {
        "id": "basic",
        "name": "Lança de espinhos",
        "kind": "damage",
        "power": 0.7,
        "cost": 0,
        "cooldown": 0,
        "description": "70% do ataque e Semente por 2 turnos. O próximo aliado a atingir o alvo se cura em 10% da própria vida máxima e consome a Semente. Recupera 24 de energia.",
        "effect": "seed"
      },
      "skill": {
        "id": "skill",
        "name": "Jardim suspenso",
        "kind": "heal",
        "power": 0.2,
        "effect": "regen",
        "cost": 30,
        "cooldown": 2,
        "description": "Cura 20% da vida máxima de um aliado e concede regeneração por 2 turnos."
      },
      "ultimate": {
        "id": "ultimate",
        "name": "Primavera eterna",
        "kind": "healAll",
        "power": 0.22,
        "effect": "cleanse",
        "cost": 80,
        "cooldown": 0,
        "description": "Cura 22% da vida máxima da equipe; depois remove todos os efeitos negativos."
      },
      "lines": {
        "select": "Toda vida merece florescer.",
        "skill": "Deixem o jardim cuidar de vocês.",
        "ultimate": "Que a primavera nunca termine!",
        "victory": "A vida encontra um caminho."
      }
    },
    {
      "id": "oren",
      "name": "Oren",
      "classId": "natural",
      "role": "Tanque",
      "title": "Colosso de musgo",
      "gender": "M",
      "lore": "Sob a armadura, vive uma floresta que já não existe nos mapas.",
      "origin": "Anel das Raízes",
      "calling": "Reunir os moradores separados pelo fechamento do Farol.",
      "story": "Oren foi guia das comunidades que viviam entre os canais subterrâneos. Nunca se considerou um guerreiro: sua tarefa era sustentar passagens e garantir que ninguém ficasse para trás. Na evacuação, as raízes se fecharam ao redor de seu corpo e passaram a responder à sua vontade. Ele aceitou carregar essa armadura viva para abrir os túneis outra vez. Cada golpe que divide com um aliado repete a promessa feita aos desaparecidos.",
      "connection": "Teme que libertar o núcleo destrua os túneis onde ainda há sobreviventes. Nima conhece uma rota que pode mantê-los seguros.",
      "quote": "O peso fica menor quando é dividido.",
      "identity": "Colosso que divide o peso do golpe",
      "synergy": "Cobre um aliado frágil; escudo e regeneração sustentam essa proteção.",
      "hp": 1380,
      "attack": 193,
      "defense": 118,
      "speed": 66,
      "weapon": "hammer",
      "animation": "roots",
      "basic": {
        "id": "basic",
        "name": "Âncora de carvalho",
        "kind": "damage",
        "power": 0.8,
        "cost": 0,
        "cooldown": 0,
        "description": "80% do ataque e ataque inimigo −20% por 2 turnos. Recupera 24 de energia.",
        "effect": "weaken"
      },
      "skill": {
        "id": "skill",
        "name": "Raízes entrelaçadas",
        "kind": "shield",
        "power": 0.14,
        "effect": "cover",
        "cost": 30,
        "cooldown": 2,
        "description": "Escudo de 14% em um aliado. Oren recebe 25% dos golpes individuais desse aliado por 2 turnos. Cada aplicação dura 2 rodadas globais; camadas somam até 25% da vida, com expiração independente."
      },
      "ultimate": {
        "id": "ultimate",
        "name": "Despertar da floresta",
        "kind": "shieldAll",
        "power": 0.1,
        "effect": "regen",
        "cost": 80,
        "cooldown": 0,
        "description": "Escudo de 10% e regeneração para todos os aliados por 2 turnos. Cada aplicação dura 2 rodadas globais; camadas somam até 25% da vida, com expiração independente."
      },
      "lines": {
        "select": "Ninguém passa por estas raízes.",
        "skill": "Firmes como o carvalho.",
        "ultimate": "Floresta, desperte!",
        "victory": "Continuamos de pé."
      }
    },
    {
      "id": "nima",
      "name": "Nima",
      "classId": "natural",
      "role": "Dano",
      "title": "Caçadora do orvalho",
      "gender": "F",
      "lore": "Segue rastros que só aparecem sob o orvalho da manhã.",
      "origin": "Margens do Anel",
      "calling": "Seguir o rastro dos primeiros fragmentos roubados.",
      "story": "Nima rastreava animais que escapavam dos jardins do Farol para a cidade. Semanas antes da queda, encontrou pegadas de máquinas em uma reserva que nunca havia recebido visitantes. Guardou um fragmento da trilha e foi tratada como alarmista. Agora os mesmos espinhos metálicos crescem dentro do pátio. Seus disparos não são fruto de fúria: ela abre uma ferida exata, observa a resposta e escolhe o próximo ponto fraco.",
      "connection": "Compartilha com Riven a investigação dos contrabandistas. Nenhum dos dois admite quanto depende das informações do outro.",
      "quote": "Tudo deixa um rastro. Até uma mentira.",
      "identity": "Caçadora que abre feridas e armaduras",
      "synergy": "Sangramento de Nima ou Riven prepara o disparo que expõe a defesa para outros atacantes.",
      "hp": 987,
      "attack": 252,
      "defense": 75,
      "speed": 114,
      "weapon": "bow",
      "animation": "thorns",
      "basic": {
        "id": "basic",
        "name": "Flecha silvestre",
        "kind": "damage",
        "power": 0.8,
        "cost": 0,
        "cooldown": 0,
        "description": "80% do ataque e sangramento por 2 turnos. Recupera 24 de energia. Sangramento reduz toda cura recebida em 35% enquanto durar.",
        "effect": "bleed"
      },
      "skill": {
        "id": "skill",
        "name": "Espinho perfurante",
        "kind": "damage",
        "power": 1.5,
        "effect": "expose",
        "cost": 30,
        "cooldown": 2,
        "description": "150% do ataque; contra sangramento: +35% e consome o efeito. Reduz defesa em 25% por 2 turnos.",
        "combo": {
          "status": "bleed",
          "multiplier": 1.35,
          "consume": true
        }
      },
      "ultimate": {
        "id": "ultimate",
        "name": "Mil espinhos",
        "kind": "aoe",
        "power": 1.65,
        "effect": "bleed",
        "cost": 80,
        "cooldown": 0,
        "description": "165% do ataque em área e sangramento por 2 turnos. Sangramento reduz toda cura recebida em 35% enquanto durar."
      },
      "lines": {
        "select": "Nenhum alvo fora do meu alcance.",
        "skill": "Um espinho basta.",
        "ultimate": "Não há fuga entre mil espinhos!",
        "victory": "O vento trouxe a vitória."
      }
    },
    {
      "id": "brin",
      "name": "Brin",
      "classId": "natural",
      "role": "Suporte",
      "title": "Oráculo da seiva",
      "gender": "M",
      "lore": "Ouve o que as raízes sussurram muito abaixo das ruínas.",
      "origin": "Santuário da Seiva",
      "calling": "Devolver às raízes os nomes que o núcleo contaminou.",
      "story": "Brin aprendeu a ouvir as árvores antes de conseguir ler as inscrições do santuário. Depois da queda, passou a encontrar vozes estranhas na seiva: lembranças de pessoas que nunca haviam caminhado pela floresta. Sua cura começa pela escuta. Retira o que não pertence ao corpo e deixa espaço para que ele se recupere. Ao lado do trio, descobre que purificar não é apagar o passado.",
      "connection": "Sylva lhe confiou sementes do último jardim. Saira o ajuda a distinguir uma memória de uma ordem do núcleo.",
      "quote": "Primeiro tiramos o veneno. Depois voltamos a crescer.",
      "identity": "Oráculo que limpa feridas persistentes",
      "synergy": "Purifica sangramento e marcas; a Semente deixa a cura chegar também aos atacantes de outras classes.",
      "hp": 1140,
      "attack": 177,
      "defense": 98,
      "speed": 99,
      "weapon": "orb",
      "animation": "spiral",
      "basic": {
        "id": "basic",
        "name": "Orbe de seiva",
        "kind": "damage",
        "power": 0.65,
        "cost": 0,
        "cooldown": 0,
        "description": "65% do ataque e Semente por 2 turnos. O próximo atacante se cura em 10% da própria vida máxima. Recupera 24 de energia.",
        "effect": "seed"
      },
      "skill": {
        "id": "skill",
        "name": "Sopro verdejante",
        "kind": "heal",
        "power": 0.18,
        "effect": "cleanse",
        "cost": 30,
        "cooldown": 1,
        "description": "Cura 18% da vida de um aliado e depois purifica efeitos negativos. Recarga de 1 ação."
      },
      "ultimate": {
        "id": "ultimate",
        "name": "Canção do mundo",
        "kind": "healAll",
        "power": 0.2,
        "effect": "regen",
        "cost": 80,
        "cooldown": 0,
        "description": "Cura 20% da vida da equipe e concede regeneração por 2 turnos."
      },
      "lines": {
        "select": "Sigam o ritmo da floresta.",
        "skill": "Respirem. Eu cuido de vocês.",
        "ultimate": "Escutem a canção do mundo!",
        "victory": "Nossa harmonia venceu."
      }
    },
    {
      "id": "axion",
      "name": "Axion",
      "classId": "tecnico",
      "role": "Tanque",
      "title": "Sentinela da última torre",
      "gender": "M",
      "lore": "Continua protegendo uma torre que ninguém se lembra de construir.",
      "origin": "Bastião do Núcleo",
      "calling": "Defender pessoas, mesmo quando o protocolo ordena o contrário.",
      "story": "Axion foi criado para coordenar as sentinelas do Farol. Seu primeiro desvio aconteceu quando se recusou a fechar uma porta antes que uma criança pudesse atravessar. Anos depois, todas as unidades receberam a ordem de contenção absoluta; ele foi o único a questionar quem a havia emitido. Arrancou o vínculo de comando e passou a operar com uma reserva limitada. Sua barreira não é obediência automática: é uma escolha renovada a cada combate.",
      "connection": "Vektor mantém seu núcleo estável. As sentinelas inimigas ainda respondem à sua presença, oferecendo pistas sobre a origem da ordem falsa.",
      "quote": "Proteção é uma decisão, não um protocolo.",
      "identity": "Sentinela que fortifica a equipe",
      "synergy": "Barreiras e redução de dano protegem suportes; seus golpes expõem alvos para Kira e Astra.",
      "hp": 1340,
      "attack": 201,
      "defense": 114,
      "speed": 80,
      "weapon": "sword",
      "animation": "hex",
      "basic": {
        "id": "basic",
        "name": "Lâmina de pulso",
        "kind": "damage",
        "power": 0.8,
        "cost": 0,
        "cooldown": 0,
        "description": "80% do ataque e defesa inimiga −25% por 2 turnos. Recupera 24 de energia.",
        "effect": "expose"
      },
      "skill": {
        "id": "skill",
        "name": "Campo de contenção",
        "kind": "shieldAll",
        "power": 0.08,
        "effect": "fortify",
        "cost": 30,
        "cooldown": 2,
        "description": "Escudo de 8%, Fortificação (−15% dano) e Sentinela para a equipe por 2 turnos. Um agressor direto recebe ataque −20% após o golpe. Cada aplicação dura 2 rodadas globais; camadas somam até 25% da vida, com expiração independente.",
        "extraEffect": "sentinel"
      },
      "ultimate": {
        "id": "ultimate",
        "name": "Protocolo zero",
        "kind": "shieldAll",
        "power": 0.16,
        "effect": "fortify",
        "cost": 80,
        "cooldown": 0,
        "description": "Escudo de 16%, Fortificação e Sentinela por 2 turnos; +10 de energia para cada aliado. Sentinela enfraquece o agressor após o golpe. Cada aplicação dura 2 rodadas globais; camadas somam até 25% da vida, com expiração independente.",
        "secondary": {
          "kind": "energy",
          "target": "allies",
          "amount": 10
        },
        "extraEffect": "sentinel"
      },
      "lines": {
        "select": "Defesa em posição.",
        "skill": "Campo de contenção, ativar.",
        "ultimate": "Protocolo zero. Agora!",
        "victory": "Equipe preservada. Missão cumprida."
      }
    },
    {
      "id": "kira",
      "name": "Kira",
      "classId": "tecnico",
      "role": "Dano",
      "title": "Engenheira de pulsos",
      "gender": "F",
      "lore": "Transforma sucata das ruínas em máquinas que desafiam o impossível.",
      "origin": "Plataformas Orbitais",
      "calling": "Desligar a arma que seu antigo esquadrão deixou apontada para a cidade.",
      "story": "Kira fazia parte da equipe de observação que vigiava o Farol das plataformas altas. Quando o comando pediu um disparo de contenção, ela viu civis na zona de impacto e recusou. A punição foi imediata: perdeu patente, acesso e companheiros. Conservou apenas o módulo de mira e os mapas de uma rede orbital ainda ativa. Sua precisão nasce da certeza de que um único disparo errado pode destruir o que pretendia salvar.",
      "connection": "Precisa dos selos de Astra e da leitura de Axion para atravessar a blindagem do núcleo sem atingir seus prisioneiros.",
      "quote": "Eu escolho o alvo. Ninguém escolhe por mim.",
      "identity": "Atiradora que atravessa barreiras",
      "synergy": "Axion, Vektor ou Nima expõem o alvo. Kira concentra dano e penetra escudos.",
      "hp": 968,
      "attack": 265,
      "defense": 73,
      "speed": 108,
      "weapon": "gun",
      "animation": "rail",
      "basic": {
        "id": "basic",
        "name": "Disparo vetorial",
        "kind": "damage",
        "power": 1,
        "cost": 0,
        "cooldown": 0,
        "description": "Disparo direto de 100% do ataque. Recupera 24 de energia."
      },
      "skill": {
        "id": "skill",
        "name": "Sobrecarga",
        "kind": "damage",
        "power": 1.65,
        "cost": 30,
        "cooldown": 2,
        "description": "165% do ataque; contra defesa exposta: +35%. 30% do dano atravessa o escudo.",
        "pierce": 0.3,
        "combo": {
          "status": "expose",
          "multiplier": 1.35,
          "consume": false
        }
      },
      "ultimate": {
        "id": "ultimate",
        "name": "Disparo orbital",
        "kind": "damage",
        "power": 2.8,
        "cost": 80,
        "cooldown": 0,
        "description": "280% do ataque em um alvo; metade do dano atravessa escudos.",
        "pierce": 0.5
      },
      "lines": {
        "select": "Alvo na mira.",
        "skill": "Sobrecarga pronta!",
        "ultimate": "Vocês não podem fugir da órbita!",
        "victory": "Precisão faz a diferença."
      }
    },
    {
      "id": "bast",
      "name": "Bast",
      "classId": "tecnico",
      "role": "Tanque",
      "title": "Muralha ambulante",
      "gender": "M",
      "lore": "Despertou sem memória, mas com a certeza de que deveria proteger.",
      "origin": "Anel de Contenção",
      "calling": "Escolher quem proteger, sem obedecer às antigas ordens da forja.",
      "story": "Bast foi construído para absorver impactos que destruiriam os trabalhadores da forja. Um comando corrompido o deixou imóvel enquanto os coletores levavam aqueles que deveria proteger. Vektor reativou seu núcleo, mas não restaurou a lista de ordens. Agora Bast se coloca entre um aliado e o perigo por decisão própria. Cada placa amassada registra uma escolha que nenhuma máquina fez por ele.",
      "connection": "Vektor mantém suas articulações funcionando. Oren lhe ensinou que dividir o peso não exige carregá-lo sozinho.",
      "quote": "Desta vez, eu escolho ficar na frente.",
      "identity": "Muralha que intercepta por um aliado",
      "synergy": "Divide o golpe individual recebido pelo aliado protegido; barreiras de outros técnicos ajudam Bast a suportar essa carga.",
      "hp": 1450,
      "attack": 184,
      "defense": 126,
      "speed": 63,
      "weapon": "gauntlet",
      "animation": "plates",
      "basic": {
        "id": "basic",
        "name": "Impacto hidráulico",
        "kind": "damage",
        "power": 0.75,
        "cost": 0,
        "cooldown": 0,
        "description": "75% do ataque e ataque inimigo −20% por 2 turnos. Recupera 24 de energia.",
        "effect": "weaken"
      },
      "skill": {
        "id": "skill",
        "name": "Linha de interceptação",
        "kind": "shield",
        "power": 0.18,
        "effect": "cover",
        "cost": 30,
        "cooldown": 2,
        "description": "Escudo de 18% em um aliado. Bast recebe 25% de seus golpes individuais por 2 turnos; golpes em área atingem normalmente. O aliado recebe 15% menos dano por 2 turnos. Cada aplicação dura 2 rodadas globais; camadas somam até 25% da vida, com expiração independente.",
        "extraEffect": "fortify"
      },
      "ultimate": {
        "id": "ultimate",
        "name": "Bastião magnético",
        "kind": "shieldAll",
        "power": 0.14,
        "effect": "fortify",
        "cost": 80,
        "cooldown": 0,
        "description": "Escudo de 14% e redução de dano de 15% para a equipe por 2 turnos. Cada aplicação dura 2 rodadas globais; camadas somam até 25% da vida, com expiração independente."
      },
      "lines": {
        "select": "Eu seguro esta linha.",
        "skill": "Atrás da minha proteção.",
        "ultimate": "Ativar bastião magnético!",
        "victory": "Nenhum aliado fica para trás."
      }
    },
    {
      "id": "vektor",
      "name": "Vektor",
      "classId": "tecnico",
      "role": "Suporte",
      "title": "Arquiteto de drones",
      "gender": "M",
      "lore": "Seus pequenos autômatos conhecem o caminho de volta para casa.",
      "origin": "Oficinas do Horizonte",
      "calling": "Recuperar as vozes que os registros oficiais apagaram.",
      "story": "Vektor consertava os pequenos drones que levavam mensagens entre os distritos. Durante o apagão, sua rede armazenou milhares de pedidos de socorro, mas o arquivo central os marcou como ruído. Ele passou meses reconstruindo cada mensagem com peças encontradas nas ruas. Seus drones de combate nasceram desse trabalho: removem interferências, redistribuem energia e mantêm aliados conectados quando os sistemas maiores falham.",
      "connection": "A última mensagem recuperada traz a voz de Vesper. Cindra identificou nela uma segunda ordem, gravada sobre a primeira.",
      "quote": "Ninguém é ruído para quem está ouvindo.",
      "identity": "Engenheiro que acelera os aliados",
      "synergy": "Entrega energia a um aliado para antecipar técnicas e supremos; remove debuffs sem precisar curar.",
      "hp": 1120,
      "attack": 188,
      "defense": 96,
      "speed": 98,
      "weapon": "orb",
      "animation": "drones",
      "basic": {
        "id": "basic",
        "name": "Drone cortante",
        "kind": "damage",
        "power": 0.75,
        "cost": 0,
        "cooldown": 0,
        "description": "75% do ataque e defesa inimiga −25% por 2 turnos. Recupera 24 de energia.",
        "effect": "expose"
      },
      "skill": {
        "id": "skill",
        "name": "Drone de manutenção",
        "kind": "support",
        "power": 0,
        "effect": "cleanse",
        "cost": 30,
        "cooldown": 2,
        "description": "Purifica um aliado, concede ataque +20% por 2 turnos e entrega até 30 de energia.",
        "secondary": {
          "kind": "energy",
          "target": "target",
          "amount": 30
        },
        "extraEffect": "empower"
      },
      "ultimate": {
        "id": "ultimate",
        "name": "Rede de cobalto",
        "kind": "shieldAll",
        "power": 0.1,
        "effect": "empower",
        "cost": 80,
        "cooldown": 0,
        "description": "Escudo de 10% e ataque +20% para a equipe por 2 turnos. Entrega até 20 de energia por aliado. Cada aplicação dura 2 rodadas globais; camadas somam até 25% da vida, com expiração independente.",
        "secondary": {
          "kind": "energy",
          "target": "allies",
          "amount": 20
        }
      },
      "lines": {
        "select": "Todos os sistemas prontos.",
        "skill": "Reparos a caminho.",
        "ultimate": "Rede de cobalto, conectar!",
        "victory": "Cálculo perfeito."
      }
    },
    {
      "id": "astra",
      "name": "Astra",
      "classId": "arcano",
      "role": "Dano",
      "title": "Cartógrafa do vazio",
      "gender": "F",
      "lore": "Desenha mapas de lugares que ainda não existem.",
      "origin": "Observatório das Marés",
      "calling": "Descobrir por que uma constelação inteira sumiu de seus mapas.",
      "story": "Astra desenhava mapas de ressonância a partir do movimento das estrelas. Na noite em que o Farol silenciou, suas medições mostraram uma impossibilidade: o núcleo continuava emitindo luz para um ponto que já não existia no céu. Ela abandonou o observatório e aprendeu a dobrar pequenas órbitas ao redor de si. Cada selo é uma coordenada; cada explosão, uma tentativa de abrir a passagem que os mapas insistem em esconder.",
      "connection": "Elun preserva um reflexo do céu anterior ao eclipse. Juntos podem localizar a âncora sem destruir o guardião.",
      "quote": "O céu não está vazio. Alguém moveu o horizonte.",
      "identity": "Cartógrafa que abre uma janela de explosão",
      "synergy": "Seu Selo aumenta o próximo golpe de qualquer aliado. Defesa exposta fortalece seu supremo.",
      "hp": 978,
      "attack": 276,
      "defense": 70,
      "speed": 104,
      "weapon": "orb",
      "animation": "orbit",
      "basic": {
        "id": "basic",
        "name": "Estilhaço astral",
        "kind": "damage",
        "power": 1,
        "cost": 0,
        "cooldown": 0,
        "description": "Estilhaço direto de 100% do ataque. Recupera 24 de energia."
      },
      "skill": {
        "id": "skill",
        "name": "Selo da órbita",
        "kind": "damage",
        "power": 1.25,
        "effect": "focus",
        "cost": 30,
        "cooldown": 2,
        "description": "125% do ataque e Selo astral por 2 turnos. O próximo golpe aliado causa +25% de dano e consome o Selo."
      },
      "ultimate": {
        "id": "ultimate",
        "name": "Colapso celeste",
        "kind": "aoe",
        "power": 1.85,
        "cost": 80,
        "cooldown": 0,
        "description": "185% do ataque em área; contra defesa exposta: +30% de dano.",
        "combo": {
          "status": "expose",
          "multiplier": 1.3,
          "consume": false
        }
      },
      "lines": {
        "select": "As estrelas já escolheram.",
        "skill": "Sua órbita termina aqui.",
        "ultimate": "Que o céu inteiro desabe!",
        "victory": "O destino ficou ao nosso lado."
      }
    },
    {
      "id": "elun",
      "name": "Elun",
      "classId": "arcano",
      "role": "Tanque",
      "title": "Tecelão de ecos",
      "gender": "M",
      "lore": "Costura fragmentos de realidades que o Nexus deixou para trás.",
      "origin": "Arquivo Prismático",
      "calling": "Salvar as lembranças aprisionadas nos espelhos do Farol.",
      "story": "Elun era restaurador de superfícies de memória: cristais capazes de guardar imagens e sensações por gerações. Quando o núcleo se partiu, os reflexos começaram a mostrar futuros contraditórios. Para impedir que essas imagens se espalhassem, ele as prendeu na própria armadura. Em combate, transforma impacto em um paradoxo breve, devolvendo parte do que recebe. O custo é conviver com lembranças que podem nunca ter pertencido a ninguém.",
      "connection": "Saira o ajuda a distinguir vozes reais de ecos fabricados. Seu escudo guarda o único reflexo do instante em que Vesper foi acorrentado.",
      "quote": "Um reflexo também pode escolher o que devolver.",
      "identity": "Espelho que transforma defesa em ataque",
      "synergy": "Protege um aliado com escudo, Espelho e Égide. Escudos recebidos de outros aliados abastecem seu supremo.",
      "hp": 1340,
      "attack": 198,
      "defense": 110,
      "speed": 78,
      "weapon": "sword",
      "animation": "prism",
      "basic": {
        "id": "basic",
        "name": "Corte prismático",
        "kind": "damage",
        "power": 0.8,
        "cost": 0,
        "cooldown": 0,
        "description": "80% do ataque e defesa inimiga −25% por 2 turnos. Recupera 24 de energia.",
        "effect": "expose"
      },
      "skill": {
        "id": "skill",
        "name": "Trama impossível",
        "kind": "shield",
        "power": 0.18,
        "effect": "mirror",
        "cost": 30,
        "cooldown": 2,
        "description": "Escudo de 18% em um aliado, Espelho (reflete 20% do dano à vida) e Égide elemental por 2 turnos: −20% do dano direto que tenha vantagem de afinidade. Cada aplicação dura 2 rodadas globais; camadas somam até 25% da vida, com expiração independente.",
        "extraEffect": "elementalWard"
      },
      "ultimate": {
        "id": "ultimate",
        "name": "Paradoxo",
        "kind": "aoe",
        "power": 1,
        "effect": "expose",
        "cost": 80,
        "cooldown": 0,
        "description": "100% do ataque em área, mais 45% do escudo armazenado. Consome o escudo e expõe a defesa por 2 turnos. Concede escudo de 8% à equipe após a conversão. Cada aplicação dura 2 rodadas globais; camadas somam até 25% da vida, com expiração independente.",
        "shieldScale": 0.45,
        "secondary": {
          "kind": "shield",
          "target": "allies",
          "power": 0.08
        }
      },
      "lines": {
        "select": "Toda muralha tem outro lado.",
        "skill": "Encontrem a saída, se puderem.",
        "ultimate": "O impossível começa agora!",
        "victory": "Mais uma possibilidade vencida."
      }
    },
    {
      "id": "saira",
      "name": "Saira",
      "classId": "arcano",
      "role": "Suporte",
      "title": "Voz das estrelas",
      "gender": "F",
      "lore": "Sua voz ainda chega de estrelas que se apagaram há séculos.",
      "origin": "Câmara das Vozes",
      "calling": "Separar a vontade de Vesper da ordem que o aprisionou.",
      "story": "Saira afinava os coros que mantinham estáveis as cinco ressonâncias do Farol. Sua voz era ouvida nos bairros durante as trocas de turno, um sinal simples de que tudo seguia funcionando. Depois do silêncio, passou a escutar notas que ninguém havia cantado. Elas vinham das pessoas presas no circuito. Aprendeu a desfazer essas interferências sem apagar quem as carregava, e leva essa delicadeza até os momentos mais violentos.",
      "connection": "Reconheceu Vesper na transmissão fragmentada. Maura ouve o que existe entre as palavras; juntas encontraram o primeiro indício da âncora.",
      "quote": "Sua voz continua aí. Eu vou encontrá-la.",
      "identity": "Voz que purifica e prepara ofensivas",
      "synergy": "Remove queimadura, sangramento e marcas. Seu supremo fortalece aliados já preparados para atacar.",
      "hp": 1140,
      "attack": 181,
      "defense": 100,
      "speed": 101,
      "weapon": "staff",
      "animation": "runes",
      "basic": {
        "id": "basic",
        "name": "Runa cintilante",
        "kind": "damage",
        "power": 0.7,
        "cost": 0,
        "cooldown": 0,
        "description": "70% do ataque e ataque inimigo −20% por 2 turnos. Recupera 24 de energia.",
        "effect": "weaken"
      },
      "skill": {
        "id": "skill",
        "name": "Maré de éter",
        "kind": "healAll",
        "power": 0.12,
        "effect": "cleanse",
        "cost": 30,
        "cooldown": 2,
        "description": "Cura 12% da vida máxima de toda a equipe; depois remove efeitos negativos."
      },
      "ultimate": {
        "id": "ultimate",
        "name": "Coro das constelações",
        "kind": "healAll",
        "power": 0.22,
        "effect": "elementalWard",
        "cost": 80,
        "cooldown": 0,
        "description": "Cura 22% da vida da equipe e concede Égide elemental por 2 turnos: −20% do dano direto com vantagem de afinidade."
      },
      "lines": {
        "select": "A maré ainda pode mudar.",
        "skill": "Deixem o éter renovar vocês.",
        "ultimate": "Constelações, cantem por nós!",
        "victory": "Trouxemos todos de volta à luz."
      }
    },
    {
      "id": "ivo",
      "name": "Ivo",
      "classId": "arcano",
      "role": "Dano",
      "title": "Peregrino dimensional",
      "gender": "M",
      "lore": "Atravessou tantas portas que esqueceu qual delas levava para casa.",
      "origin": "Passagens Dimensionais",
      "calling": "Encontrar a porta pela qual as ressonâncias foram desviadas.",
      "story": "Ivo mapeava atalhos entre distritos distantes. Na noite do silêncio, todas as suas portas passaram a levar ao mesmo corredor vazio. Para escapar, aprendeu a levar um fragmento de efeito de um lugar a outro sem aumentar sua força. Em combate, uma ferida já aberta pode atravessar uma fenda e alcançar outro adversário. Ele sabe que cada atalho cobra atenção: uma porta mal escolhida também espalha o desastre.",
      "connection": "Astra calcula os destinos que Ivo perdeu. As marcas de Maura deixam rastros que continuam visíveis entre mundos.",
      "quote": "O caminho muda. A consequência vem junto.",
      "identity": "Peregrino que espalha aflições existentes",
      "synergy": "Transmite uma queimadura, sangramento ou marca obscura já aplicada, mantendo a duração restante e a origem da marca.",
      "hp": 1006,
      "attack": 241,
      "defense": 78,
      "speed": 110,
      "weapon": "dual",
      "animation": "rift",
      "basic": {
        "id": "basic",
        "name": "Dardo de fenda",
        "kind": "damage",
        "power": 0.8,
        "cost": 0,
        "cooldown": 0,
        "description": "80% do ataque e defesa exposta por 2 turnos. Recupera 24 de energia.",
        "effect": "expose"
      },
      "skill": {
        "id": "skill",
        "name": "Eco entre mundos",
        "kind": "damage",
        "power": 1.15,
        "cost": 30,
        "cooldown": 2,
        "description": "115% do ataque. Copia uma queimadura, sangramento ou marca do alvo para outro inimigo vivo, com a duração restante. Não cria nem acumula aflições.",
        "spread": true
      },
      "ultimate": {
        "id": "ultimate",
        "name": "Horizonte quebrado",
        "kind": "aoe",
        "power": 1.5,
        "effect": "weaken",
        "cost": 80,
        "cooldown": 0,
        "description": "150% do ataque em área e ataque inimigo −20% por 2 turnos. Concede escudo de 6% à equipe. Cada aplicação dura 2 rodadas globais; camadas somam até 25% da vida, com expiração independente.",
        "secondary": {
          "kind": "shield",
          "target": "allies",
          "power": 0.06
        }
      },
      "lines": {
        "select": "Um passo entre dois mundos.",
        "skill": "Vocês vão sentir este eco.",
        "ultimate": "Vou quebrar o horizonte!",
        "victory": "Esta realidade é nossa."
      }
    },
    {
      "id": "vesper",
      "name": "Vesper",
      "classId": "sombrio",
      "role": "Tanque",
      "title": "Lâmina do eclipse",
      "gender": "M",
      "lore": "Caça os ecos que escapam pela borda de cada eclipse.",
      "origin": "Vigília do Eclipse",
      "calling": "Romper o juramento que foi transformado em corrente.",
      "story": "Vesper aceitou guardar o Farol quando as outras ordens já disputavam seu controle. Seu juramento protegia o núcleo e todas as vidas conectadas a ele. Alguém reescreveu esse vínculo durante o apagão: agora a própria lealdade o força a atacar quem tenta chegar à âncora. Ele ainda consegue escolher pequenos silêncios entre os golpes. Foi em um deles que enviou o pedido de socorro que trouxe o trio até aqui.",
      "connection": "No capítulo I, o chefe é Vesper sob o domínio da âncora; a versão do elenco representa sua vontade livre. Libertá-lo não exige excluir o herói da equipe.",
      "quote": "Se minha lâmina se erguer, escutem o que minha voz pede.",
      "identity": "Duelista que protege por contra-ataques",
      "synergy": "Atrai golpes individuais, enfraquece rivais e responde com uma riposta enquanto mantém escudo.",
      "hp": 1320,
      "attack": 211,
      "defense": 108,
      "speed": 76,
      "weapon": "scythe",
      "animation": "crescent",
      "basic": {
        "id": "basic",
        "name": "Corte do ocaso",
        "kind": "damage",
        "power": 0.8,
        "cost": 0,
        "cooldown": 0,
        "description": "80% do ataque e ataque inimigo −20% por 2 turnos. Recupera 24 de energia.",
        "effect": "weaken"
      },
      "skill": {
        "id": "skill",
        "name": "Guarda do eclipse",
        "kind": "shield",
        "power": 0.14,
        "effect": "taunt",
        "cost": 30,
        "cooldown": 2,
        "description": "Escudo próprio de 14%. Provocação e Riposta por 2 turnos pessoais: atrai golpes individuais e responde com 30% do ataque, mas a defesa de Vesper cai 25% enquanto provoca. Área continua atingindo todos. Cada aplicação dura 2 rodadas globais; camadas somam até 25% da vida, com expiração independente.",
        "self": true,
        "extraEffect": "riposte",
        "duration": 2
      },
      "ultimate": {
        "id": "ultimate",
        "name": "Eclipse absoluto",
        "kind": "aoe",
        "power": 1.1,
        "effect": "weaken",
        "cost": 80,
        "cooldown": 0,
        "description": "110% do ataque em área, ataque inimigo −20% por 2 turnos e cura própria de 8%.",
        "secondary": {
          "kind": "heal",
          "target": "actor",
          "power": 0.08
        }
      },
      "lines": {
        "select": "Atrás de mim.",
        "skill": "Eu serei o alvo.",
        "ultimate": "O eclipse será absoluto!",
        "victory": "Enquanto eu estiver aqui, vocês vivem."
      }
    },
    {
      "id": "maura",
      "name": "Maura",
      "classId": "sombrio",
      "role": "Suporte",
      "title": "Dama dos sussurros",
      "gender": "F",
      "lore": "Conhece todos os nomes que as ruínas tentaram esquecer.",
      "origin": "Casas do Véu",
      "calling": "Recuperar os nomes roubados das famílias do distrito.",
      "story": "Maura era a guardiã dos ritos de despedida das Casas do Véu. Seu ofício preservava laços: uma história contada no momento certo impedia que alguém fosse esquecido. Depois da queda, famílias inteiras passaram a recordar a dor de uma perda sem saber quem haviam perdido. Ela aprendeu a seguir essas feridas como fios. Seus pactos não celebram o sofrimento; procuram devolver aos vivos a força que o núcleo tomou deles.",
      "connection": "Riven lhe entrega fragmentos encontrados no mercado clandestino. Saira consegue dar voz aos nomes que Maura recupera.",
      "quote": "Uma cicatriz também é uma forma de lembrar.",
      "identity": "Tecelã que transforma feridas em sustento",
      "synergy": "Nima abre sangramento e Noct aplica marcas; qualquer uma dessas aflições aumenta a cura do Pacto.",
      "hp": 1190,
      "attack": 188,
      "defense": 101,
      "speed": 93,
      "weapon": "orb",
      "animation": "threads",
      "basic": {
        "id": "basic",
        "name": "Fio espectral",
        "kind": "damage",
        "power": 0.7,
        "cost": 0,
        "cooldown": 0,
        "description": "70% do ataque e Marca obscura por 2 turnos: 3,5% da vida por ativação; o autor recupera 60% do dano periódico real. Recupera 24 de energia.",
        "effect": "darkmark"
      },
      "skill": {
        "id": "skill",
        "name": "Pacto silencioso",
        "kind": "damage",
        "power": 0.9,
        "effect": "weaken",
        "cost": 30,
        "cooldown": 2,
        "description": "90% do ataque e enfraquecimento por 2 turnos. Cura o aliado mais ferido em 14%; contra sangramento ou marca obscura, cura 21%.",
        "secondary": {
          "kind": "heal",
          "target": "lowestAlly",
          "power": 0.14,
          "multiplier": 1.5,
          "whenStatuses": [
            "bleed",
            "darkmark"
          ]
        }
      },
      "ultimate": {
        "id": "ultimate",
        "name": "Réquiem das sombras",
        "kind": "supportAll",
        "power": 0,
        "effect": "cleanse",
        "cost": 80,
        "cooldown": 0,
        "description": "Purifica a equipe e entrega até +20 de energia a cada aliado.",
        "secondary": {
          "kind": "energy",
          "target": "allies",
          "amount": 20
        }
      },
      "lines": {
        "select": "Até o silêncio deixa marcas.",
        "skill": "Todo pacto tem um preço.",
        "ultimate": "Escutem o réquiem das sombras!",
        "victory": "O silêncio voltou a ser nosso."
      }
    },
    {
      "id": "noct",
      "name": "Noct",
      "classId": "sombrio",
      "role": "Dano",
      "title": "Vigia sem rosto",
      "gender": "M",
      "lore": "Permanece imóvel entre os mundos, esperando um chamado.",
      "origin": "Vigília do Véu",
      "calling": "Caçar o portador da primeira marca imposta ao Farol.",
      "story": "Noct guardava a fronteira entre as lembranças e seus ecos. Quando a âncora foi instalada, sentiu uma marca crescer no próprio peito. Em vez de arrancá-la, aprendeu a seguir sua origem. Seu silêncio esconde uma disciplina severa: escolhe uma presa, observa a aflição que ela carrega e concentra nela o golpe decisivo. O poder drenado nunca lhe devolve tudo o que perdeu.",
      "connection": "Maura identifica as marcas que pertencem à âncora. Vesper reconhece em Noct o peso de um juramento usado contra seu guardião.",
      "quote": "Eu consigo ouvir a marca, mesmo quando você se cala.",
      "identity": "Vigia que executa uma presa marcada",
      "synergy": "Maura prepara marcas, Nima fornece sangramento e Ivo espalha a aflição. Noct converte uma dessas aberturas em dano concentrado.",
      "hp": 1072,
      "attack": 240,
      "defense": 88,
      "speed": 82,
      "weapon": "gauntlet",
      "animation": "claws",
      "basic": {
        "id": "basic",
        "name": "Garra noturna",
        "kind": "damage",
        "power": 0.8,
        "cost": 0,
        "cooldown": 0,
        "description": "80% do ataque e Marca obscura por 2 turnos: drena 3,5% da vida por ativação; o autor recupera 60% do dano periódico real. Recupera 24 de energia.",
        "effect": "darkmark"
      },
      "skill": {
        "id": "skill",
        "name": "Cobrança do vazio",
        "kind": "damage",
        "power": 1.45,
        "cost": 30,
        "cooldown": 2,
        "description": "145% do ataque. Contra marca obscura ou sangramento: +25%, consumindo apenas uma dessas aflições.",
        "combo": {
          "statuses": [
            "darkmark",
            "bleed"
          ],
          "multiplier": 1.25,
          "consume": true
        }
      },
      "ultimate": {
        "id": "ultimate",
        "name": "Noite sem fim",
        "kind": "damage",
        "power": 2.4,
        "cost": 80,
        "cooldown": 0,
        "description": "240% do ataque em uma presa. Contra marca ou sangramento: +20%. Abaixo de 35% da vida: mais +20%.",
        "combo": {
          "statuses": [
            "darkmark",
            "bleed"
          ],
          "multiplier": 1.2,
          "consume": false
        },
        "executeThreshold": 0.35,
        "executeMultiplier": 1.2
      },
      "lines": {
        "select": "Eu já encontrei sua fraqueza.",
        "skill": "O vazio veio cobrar.",
        "ultimate": "Que esta noite nunca termine!",
        "victory": "A escuridão conhece o vencedor."
      }
    },
    {
      "id": "riven",
      "name": "Riven",
      "classId": "sombrio",
      "role": "Dano",
      "title": "Mercador de memórias",
      "gender": "M",
      "lore": "Vende lembranças alheias para comprar o próprio passado.",
      "origin": "Passagens do Véu",
      "calling": "Cobrar a dívida de quem vendeu os primeiros fragmentos.",
      "story": "Riven trabalhava como mensageiro nas passagens que não apareciam nos mapas. Aceitou transportar uma caixa selada na semana anterior ao apagão e descobriu tarde demais que carregava uma parte do Farol. Desde então segue o mesmo circuito de compradores, acumulando nomes em vez de moedas. Sua maneira de lutar é paciente: abre uma oportunidade, mantém a pressão e só termina quando consegue alcançar o responsável.",
      "connection": "Nima encontrou a trilha que ele perdeu fora da cidade. Maura o impede de confundir justiça com a vontade de desaparecer junto dos culpados.",
      "quote": "Algumas dívidas não terminam quando alguém cai.",
      "identity": "Executor que prepara a própria oportunidade",
      "synergy": "Sangramento aliado habilita seu combo. Alvos abaixo de 35% da vida ficam mais expostos à finalização.",
      "hp": 996,
      "attack": 263,
      "defense": 76,
      "speed": 107,
      "weapon": "dual",
      "animation": "daggers",
      "basic": {
        "id": "basic",
        "name": "Adaga de obsidiana",
        "kind": "damage",
        "power": 0.8,
        "cost": 0,
        "cooldown": 0,
        "description": "80% do ataque e sangramento por 2 turnos. Recupera 24 de energia. Sangramento reduz toda cura recebida em 35% enquanto durar.",
        "effect": "bleed"
      },
      "skill": {
        "id": "skill",
        "name": "Dívida de sangue",
        "kind": "damage",
        "power": 1.6,
        "cost": 30,
        "cooldown": 2,
        "description": "160% do ataque; contra sangramento: +35%. Contra alvos abaixo de 35% da vida: mais +30%.",
        "combo": {
          "status": "bleed",
          "multiplier": 1.35,
          "consume": false
        },
        "executeThreshold": 0.35,
        "executeMultiplier": 1.3
      },
      "ultimate": {
        "id": "ultimate",
        "name": "Última lembrança",
        "kind": "damage",
        "power": 2.65,
        "cost": 80,
        "cooldown": 0,
        "description": "265% do ataque em um alvo. Contra sangramento: +25%, consumindo a ferida.",
        "combo": {
          "status": "bleed",
          "multiplier": 1.25,
          "consume": true
        }
      },
      "lines": {
        "select": "Guarde bem sua última lembrança.",
        "skill": "Sua dívida é comigo.",
        "ultimate": "Lembre-se deste instante!",
        "victory": "Uma dívida a menos."
      }
    },
    {
      "id": "auren",
      "name": "Auren",
      "classId": "lumi",
      "role": "Tanque",
      "title": "Juramento solar",
      "gender": "M",
      "lore": "Mantém um juramento feito ao sol, mesmo durante a noite.",
      "origin": "Vigília do Sol Tardio",
      "calling": "Cumprir um juramento que nenhuma noite conseguiu encerrar.",
      "story": "Auren guardava as passagens externas do Farol quando a ordem de contenção fechou as portas. Fez um juramento ao sol que não dependia de sua presença no céu: manter um caminho aberto para quem ainda estivesse voltando. Durante o apagão, sua lança se tornou uma referência entre a fumaça e as máquinas. A luz Lumi de sua ordem protege as travessias entre as cinco ressonâncias; não era uma sexta câmara do núcleo. Ele chega às ruínas procurando as pessoas que ainda não conseguiram atravessar.",
      "connection": "Reconhece em Axion a mesma escolha de proteger pessoas acima de uma ordem. Solen aprendeu com ele a transformar defesa em uma abertura para responder.",
      "quote": "Um juramento também ilumina durante a noite.",
      "identity": "Juramento que protege e purifica um aliado",
      "synergy": "Remove aflições de quem precisa continuar agindo; sua égide resiste à vantagem de afinidade. Solen aproveita o enfraquecimento do julgamento.",
      "hp": 1410,
      "attack": 180,
      "defense": 120,
      "speed": 78,
      "weapon": "spear",
      "animation": "lance",
      "basic": {
        "id": "basic",
        "name": "Lança radiante",
        "kind": "damage",
        "power": 0.75,
        "cost": 0,
        "cooldown": 0,
        "description": "75% do ataque e escudo próprio de 2% da vida máxima. Recupera 24 de energia. Cada aplicação dura 2 rodadas globais; camadas somam até 25% da vida, com expiração independente.",
        "secondary": {
          "kind": "shield",
          "target": "actor",
          "power": 0.02
        }
      },
      "skill": {
        "id": "skill",
        "name": "Aurora protetora",
        "kind": "shield",
        "power": 0.18,
        "effect": "cleanse",
        "cost": 30,
        "cooldown": 2,
        "description": "Escudo de 18% da vida máxima em um aliado, purifica efeitos negativos e concede Égide elemental por 2 turnos: −20% do dano direto com vantagem de afinidade. Cada aplicação dura 2 rodadas globais; camadas somam até 25% da vida, com expiração independente.",
        "extraEffect": "elementalWard"
      },
      "ultimate": {
        "id": "ultimate",
        "name": "Julgamento da aurora",
        "kind": "aoe",
        "power": 1.05,
        "effect": "weaken",
        "cost": 80,
        "cooldown": 0,
        "description": "105% do ataque em todos os rivais e ataque inimigo −20% por 2 turnos. Concede escudo de 6% da vida máxima a cada aliado. Cada aplicação dura 2 rodadas globais; camadas somam até 25% da vida, com expiração independente.",
        "secondary": {
          "kind": "shield",
          "target": "allies",
          "power": 0.06
        }
      },
      "lines": {
        "select": "Meu juramento continua aceso.",
        "skill": "A aurora protege você.",
        "ultimate": "Que a luz sustente nosso caminho!",
        "victory": "Guardamos mais um amanhecer."
      }
    },
    {
      "id": "elyra",
      "name": "Elyra",
      "classId": "lumi",
      "role": "Suporte",
      "title": "Faroleira das almas",
      "gender": "F",
      "lore": "Seu farol guia as almas que se perderam entre duas auroras.",
      "origin": "Faróis das Duas Auroras",
      "calling": "Guiar de volta as almas que o apagão deixou sem caminho.",
      "story": "Elyra mantinha pequenas luzes nos caminhos que ligavam os distritos ao Farol. Não eram monumentos: marcavam abrigo, água e os nomes de quem podia ajudar. Depois do silêncio, começou a encontrar viajantes que se lembravam da partida, mas não de onde deveriam chegar. Ela passou a recolher suas histórias e a levá-las consigo. Sua luz não apaga feridas nem recupera os mortos; oferece proteção suficiente para que os vivos encontrem o próximo passo entre duas auroras.",
      "connection": "Trabalha com Maura para devolver nomes às lembranças resgatadas. Saira reconhece entre suas histórias vozes que continuam presas ao circuito do Farol.",
      "quote": "Você não precisa encontrar o caminho sozinho.",
      "identity": "Faroleira que acolhe feridas antes da próxima travessia",
      "synergy": "Cura antes de purificar, preservando a regra do sangramento. Barreiras pequenas dão tempo para aliados frágeis responderem.",
      "hp": 1100,
      "attack": 159,
      "defense": 100,
      "speed": 98,
      "weapon": "staff",
      "animation": "halo",
      "basic": {
        "id": "basic",
        "name": "Raio de alvorada",
        "kind": "damage",
        "power": 0.65,
        "cost": 0,
        "cooldown": 0,
        "description": "65% do ataque. Recupera 24 de energia."
      },
      "skill": {
        "id": "skill",
        "name": "Luz que acolhe",
        "kind": "heal",
        "power": 0.2,
        "effect": "cleanse",
        "cost": 30,
        "cooldown": 2,
        "description": "Cura 20% da vida máxima de um aliado, depois purifica efeitos negativos e concede escudo de 4%. Cada aplicação dura 2 rodadas globais; camadas somam até 25% da vida, com expiração independente.",
        "secondary": {
          "kind": "shield",
          "target": "target",
          "power": 0.04
        }
      },
      "ultimate": {
        "id": "ultimate",
        "name": "Segundo amanhecer",
        "kind": "healAll",
        "power": 0.16,
        "effect": "cleanse",
        "cost": 80,
        "cooldown": 0,
        "description": "Cura 16% da vida máxima da equipe, depois purifica efeitos negativos e concede escudo de 6% a cada aliado vivo. Cada aplicação dura 2 rodadas globais; camadas somam até 25% da vida, com expiração independente.",
        "secondary": {
          "kind": "shield",
          "target": "allies",
          "power": 0.06
        }
      },
      "lines": {
        "select": "Há lugar para você na luz.",
        "skill": "Respire. Eu estou aqui.",
        "ultimate": "Um novo amanhecer para todos!",
        "victory": "Ninguém atravessa sozinho."
      }
    },
    {
      "id": "solen",
      "name": "Solen",
      "classId": "lumi",
      "role": "Dano",
      "title": "Monge do horizonte",
      "gender": "M",
      "lore": "Treina para alcançar um horizonte que se afasta a cada passo.",
      "origin": "Claustro do Horizonte",
      "calling": "Alcançar a linha de luz que continua recuando diante dele.",
      "story": "Solen treinava observando o horizonte nas paredes abertas de um claustro antigo. A cada amanhecer, repetia os mesmos movimentos e encontrava uma distância nova entre intenção e força. Quando a luz do Farol desapareceu, percebeu que os selos do claustro guardavam o ritmo de suas máquinas. Partiu para descobrir quem havia interrompido esse pulso. Seus golpes procuram dispersar o ímpeto do rival antes de concentrar a própria luz; mesmo sob mil sóis, continua buscando um instante de equilíbrio.",
      "connection": "Auren lhe ensinou que abrir espaço pode ser mais importante que avançar. Astra compara seus selos aos mapas do horizonte que desapareceram no eclipse.",
      "quote": "O horizonte recua. Eu continuo caminhando.",
      "identity": "Monge que abre e consome janelas de enfraquecimento",
      "synergy": "Seu selo reduz o ataque rival. Mil sóis consome essa abertura, inclusive quando criada por Oren, Saira ou Auren.",
      "hp": 1040,
      "attack": 249,
      "defense": 84,
      "speed": 106,
      "weapon": "gauntlet",
      "animation": "rays",
      "basic": {
        "id": "basic",
        "name": "Palma luminosa",
        "kind": "damage",
        "power": 1,
        "cost": 0,
        "cooldown": 0,
        "description": "100% do ataque. Recupera 24 de energia."
      },
      "skill": {
        "id": "skill",
        "name": "Selo do horizonte",
        "kind": "aoe",
        "power": 0.9,
        "effect": "weaken",
        "cost": 30,
        "cooldown": 2,
        "description": "90% do ataque em todos os rivais e ataque inimigo −20% por 2 turnos."
      },
      "ultimate": {
        "id": "ultimate",
        "name": "Mil sóis",
        "kind": "aoe",
        "power": 1.65,
        "cost": 80,
        "cooldown": 0,
        "description": "165% do ataque em todos os rivais. Contra enfraquecimento: +20% e consome apenas esse efeito.",
        "combo": {
          "status": "weaken",
          "multiplier": 1.2,
          "consume": true
        }
      },
      "lines": {
        "select": "O horizonte ainda nos espera.",
        "skill": "Deixe sua força se dispersar.",
        "ultimate": "Mil sóis, um só instante!",
        "victory": "Mais um passo além da noite."
      }
    },
    {
      "id": "zaya",
      "name": "Zaya",
      "classId": "lumi",
      "role": "Suporte",
      "title": "Mensageira dourada",
      "gender": "F",
      "lore": "Leva mensagens de uma era que ainda não começou.",
      "origin": "Rotas do Poente",
      "calling": "Entregar mensagens de uma aurora que ainda não chegou.",
      "story": "Zaya cruzava as rotas do poente levando notícias entre postos que nunca se viam. Após o apagão, algumas cartas passaram a descrever lugares antes que ela os conhecesse. Ela não sabe quem as escreveu, nem trata seus avisos como destinos inevitáveis. Guarda cada mensagem até encontrar alguém capaz de escolher o que fazer com ela. Sua luz dourada acompanha o ritmo da equipe: uma pausa para respirar e energia suficiente para voltar a agir, sem prometer que o amanhã está garantido.",
      "connection": "Vektor tenta datar as mensagens sem apagar seus remetentes. Riven conhece caminhos para entregá-las; Elyra oferece abrigo a quem precisa esperar a próxima aurora.",
      "quote": "Uma mensagem só termina quando encontra alguém.",
      "identity": "Mensageira que devolve o ritmo à equipe",
      "synergy": "Pequenas curas e energia distribuída ajudam aliados de qualquer afinidade a alcançar suas técnicas; a renovação continua limitada pela Fratura.",
      "hp": 1010,
      "attack": 182,
      "defense": 78,
      "speed": 113,
      "weapon": "bow",
      "animation": "wings",
      "basic": {
        "id": "basic",
        "name": "Flecha do poente",
        "kind": "damage",
        "power": 0.7,
        "cost": 0,
        "cooldown": 0,
        "description": "70% do ataque. Recupera 24 de energia."
      },
      "skill": {
        "id": "skill",
        "name": "Bênção do crepúsculo",
        "kind": "healAll",
        "power": 0.1,
        "cost": 30,
        "cooldown": 2,
        "description": "Cura 10% da vida máxima da equipe e entrega até 6 de energia por aliado vivo.",
        "secondary": {
          "kind": "energy",
          "target": "allies",
          "amount": 6
        }
      },
      "ultimate": {
        "id": "ultimate",
        "name": "Asas da eternidade",
        "kind": "healAll",
        "power": 0.18,
        "effect": "cleanse",
        "cost": 80,
        "cooldown": 0,
        "description": "Cura 18% da vida máxima da equipe, depois purifica efeitos negativos e entrega até 10 de energia por aliado vivo. Não ressuscita.",
        "secondary": {
          "kind": "energy",
          "target": "allies",
          "amount": 10
        }
      },
      "lines": {
        "select": "Trago notícias de outra aurora.",
        "skill": "O próximo passo é de vocês.",
        "ultimate": "Abram as asas do amanhã!",
        "victory": "Esta mensagem merece chegar."
      }
    }
  ],
  "CHAPTERS": [
    {
      "id": "beacon",
      "eyebrow": "CAPÍTULO I",
      "name": "O Farol Partido",
      "arena": "sanctum",
      "color": "#79ceef",
      "summary": "A cidade perdeu seu pulso. Atravesse os portões, liberte o pátio e rompa a âncora que aprisiona Vesper."
    },
    {
      "id": "tides",
      "eyebrow": "CAPÍTULO II",
      "name": "Marés da Memória",
      "arena": "tides",
      "color": "#70dfd7",
      "summary": "As coordenadas do Farol levam ao Observatório Submerso. Recupere os nomes antes que a cidade esqueça seus guardiões."
    },
    {
      "id": "forge",
      "eyebrow": "CAPÍTULO III",
      "name": "A Última Fornalha",
      "arena": "forge",
      "color": "#f7ae79",
      "summary": "O sinal roubado alimenta uma forja além do Trono. Interrompa a extração e devolva ao Farol as ressonâncias."
    }
  ],
  "MISSIONS": [
    {
      "id": "gate",
      "chapter": "beacon",
      "arena": "sanctum",
      "name": "01 · Os portões silenciosos",
      "location": "SANCTUM · PORTÃO NORTE",
      "story": "O Farol apagou durante a vigília. Sentinelas corrompidos bloqueiam a entrada principal do Sanctum.",
      "dialogue": [
        {
          "hero": "veyra",
          "text": "O Farol apagou. Se não reabrirmos este portão agora, a cidade inteira cai no escuro."
        },
        {
          "hero": "axion",
          "text": "Mantenham formação. As sentinelas responderam a outro sinal — precisamos abrir caminho."
        },
        {
          "hero": "sylva",
          "text": "Estou com vocês. Vou sustentar a linha enquanto rompem o bloqueio."
        }
      ],
      "ending": "O portão cede. Pelas frestas do pátio, ecos distorcidos repetem o nome do guardião do eclipse.",
      "enemies": [
        "bast",
        "brin",
        "noct"
      ],
      "enemyNames": [
        "Sentinela do Portão",
        "Vigia das Raízes",
        "Sombra da Vigília"
      ],
      "scale": 0.72,
      "reward": "ember",
      "tip": "Use ataques básicos para acumular Energia e aproveite a vantagem de classe (+25%)."
    },
    {
      "id": "court",
      "chapter": "beacon",
      "arena": "sanctum",
      "name": "02 · Ecos no pátio",
      "location": "PÁTIO DAS RAÍZES",
      "story": "O Acólito conduz o ritual de selamento enquanto seus guardas seguram a passagem. Quebre a defesa antes que o selo se feche.",
      "dialogue": [
        {
          "hero": "astra",
          "text": "O ritual está sugando a ressonância do pátio inteiro. Derrubem o conjurador primeiro!"
        },
        {
          "hero": "cindra",
          "text": "Deixa comigo. Minhas flechas alcançam qualquer linha de fundo."
        }
      ],
      "ending": "A passagem se abre. Uma voz pede que vocês destruam a âncora do eclipse, mesmo que Vesper lute para impedi-los.",
      "enemies": [
        "oren",
        "axion",
        "maura"
      ],
      "enemyNames": [
        "Guarda de Musgo",
        "Sentinela do Pátio",
        "Acólito do Véu"
      ],
      "scale": 0.84,
      "reward": "sap",
      "tip": "Foque dano no Acólito do Véu ou use ataques em área para furar a linha defensiva."
    },
    {
      "id": "eclipse",
      "chapter": "beacon",
      "arena": "sanctum",
      "name": "03 · O guardião do eclipse",
      "location": "NÚCLEO DO FAROL · CHEFE",
      "boss": true,
      "story": "Preso ao núcleo por correntes de éter, Vesper é forçado a defender a âncora. Vença o guardião e seus servos para libertá-lo.",
      "dialogue": [
        {
          "hero": "astra",
          "text": "O núcleo está drenando o guardião. Se cortarmos a âncora, ele pode escolher por si."
        },
        {
          "hero": "vesper",
          "text": "Fiquem longe da âncora! Enquanto o juramento me prender, ninguém atravessa o eclipse."
        },
        {
          "hero": "veyra",
          "text": "Então vamos quebrar essas correntes agora. Preparem os Supremos!"
        }
      ],
      "ending": "O eclipse se desfaz. Livre da âncora, Vesper guarda um caco do Farol: as coordenadas apontam para o Observatório das Marés.",
      "enemies": [
        "vesper",
        "axion",
        "saira"
      ],
      "enemyNames": [
        "Vesper · Preso ao Eclipse",
        "Guarda da Âncora",
        "Eco do Farol"
      ],
      "scale": 0.96,
      "reward": "pulse",
      "tip": "Chefe: Vesper gera escudos e drena vida. Guarde a Ressonância de Trio para romper a fase crítica!",
      "bossPhase": {
        "slot": 0,
        "name": "Âncora Instável",
        "ratio": 0.5
      }
    },
    {
      "id": "tidal-gate",
      "chapter": "tides",
      "arena": "tides",
      "name": "04 · A escadaria das marés",
      "location": "OBSERVATÓRIO · CAIS EXTERIOR",
      "story": "A água recua revelando a escadaria submersa. Vigias de sal repetem nomes esquecidos dos guardiões da cidade.",
      "dialogue": [
        {
          "hero": "saira",
          "text": "Ouçam a água... esse coro não pertence à maré. São as memórias desviadas do Farol."
        },
        {
          "hero": "elun",
          "text": "Os espelhos prismáticos da escadaria estão refletindo o sinal. Vamos recuperar o acesso."
        }
      ],
      "ending": "Sob a escadaria, Saira reconhece os registros desviados. O caminho até a Sala dos Nomes está aberto.",
      "enemies": [
        "elun",
        "nima",
        "brin"
      ],
      "enemyNames": [
        "Vigia de Sal",
        "Caçadora da Maré",
        "Coro Submerso"
      ],
      "scale": 0.98,
      "reward": "ember",
      "tip": "Use habilidades de controle e purificação para neutralizar sangramentos e lentidões."
    },
    {
      "id": "tidal-archive",
      "chapter": "tides",
      "arena": "tides",
      "name": "05 · O arquivo submerso",
      "location": "OBSERVATÓRIO · SALA DOS NOMES",
      "story": "Os registros nos cristais de sal precisam atravessar o canal de memória. Vença os guardiões ou proteja o trio por 4 rodadas.",
      "dialogue": [
        {
          "hero": "vektor",
          "text": "Iniciando transferência dos arquivos! Segurem os intrusos enquanto estabilizo o canal."
        },
        {
          "hero": "kira",
          "text": "Mira travada. Ninguém toca nesses cristais."
        }
      ],
      "ending": "Os registros voltam a ter voz. Todos apontam para o mesmo destino: a energia foi enviada à Última Fornalha.",
      "enemies": [
        "saira",
        "maura",
        "riven"
      ],
      "enemyNames": [
        "Sereia do Sal",
        "Dama do Arquivo",
        "Coletor de Nomes"
      ],
      "scale": 1.04,
      "reward": "sap",
      "tip": "Escudos e curas mantêm seu trio inteiro sob fogo cruzado sombrio e arcano."
    },
    {
      "id": "tidal-heart",
      "chapter": "tides",
      "arena": "tides",
      "name": "06 · A guardiã da memória",
      "location": "OBSERVATÓRIO · CÂMARA LUNAR · CHEFE",
      "boss": true,
      "story": "A Guardiã Lunar confunde o trio com os saqueadores do núcleo. Uma Corrente do Éter acelera a recarga básica de energia na câmara.",
      "dialogue": [
        {
          "hero": "saira",
          "text": "A maré devolveu os nomes. Agora precisamos mostrar à Guardiã que viemos restaurar o Farol."
        },
        {
          "hero": "oren",
          "text": "Fico na passagem. Tragam a Guardiã para longe da comporta!"
        },
        {
          "hero": "elyra",
          "text": "Que a luz revele nossa intenção quando o selo se abrir."
        }
      ],
      "ending": "A Guardiã devolve os nomes à cidade e abre a passagem da forja. Fim do Capítulo II!",
      "enemies": [
        "elyra",
        "oren",
        "astra"
      ],
      "enemyNames": [
        "Guardiã da Memória",
        "Colosso da Comporta",
        "Sombra Astral"
      ],
      "scale": 1.1,
      "reward": "crit",
      "field": {
        "name": "Corrente do Éter",
        "basicEnergyBonus": 8
      },
      "tip": "Campo ativo — Corrente do Éter: ataques básicos geram +8 de energia extra!",
      "bossPhase": {
        "slot": 0,
        "name": "Maré Astral",
        "ratio": 0.5
      }
    },
    {
      "id": "forge-road",
      "chapter": "forge",
      "arena": "forge",
      "name": "07 · A estrada das cinzas",
      "location": "ÚLTIMA FORNALHA · PONTE EXTERIOR",
      "story": "Cinzas cobrem a ponte que liga o Trono à forja. Os coletores cercam a carga de fragmentos resgatados.",
      "dialogue": [
        {
          "hero": "torv",
          "text": "Reconheço esse cheiro de escória. Foi aqui que drenaram o calor das minhas montanhas."
        },
        {
          "hero": "rhazen",
          "text": "Fiquem atrás do meu escudo. Nenhuma máquina da forja vai quebrar nossa linha."
        }
      ],
      "ending": "O trio atravessa a ponte com os fragmentos. Veyra reconhece na carga a luz da manhã perdida de sua cidade.",
      "enemies": [
        "torv",
        "bast",
        "cindra"
      ],
      "enemyNames": [
        "Coletor Vulcânico",
        "Autômato da Ponte",
        "Atiradora das Cinzas"
      ],
      "scale": 1.14,
      "reward": "ember",
      "tip": "Inimigos Ígneos aplicam queimadura contínua — leve um Suporte ou Tanque com escudo."
    },
    {
      "id": "forge-relay",
      "chapter": "forge",
      "arena": "forge",
      "name": "08 · O coração das máquinas",
      "location": "ÚLTIMA FORNALHA · ANEL DE CONTENÇÃO",
      "story": "O Comandante do Relé prepara a extração final dos fragmentos. Derrube o anel de contenção antes que o núcleo se feche.",
      "dialogue": [
        {
          "hero": "kira",
          "text": "O anel de contenção está quase carregado. Se desligarmos o comandante, o circuito inteiro cai."
        },
        {
          "hero": "ivo",
          "text": "Abro a brecha pelo flanco. Ataquem assim que o escudo ceder!"
        }
      ],
      "ending": "Os relés silenciam. Pela primeira vez, o Farol responde sem interferência. Resta apenas o Arconte.",
      "enemies": [
        "vektor",
        "rhazen",
        "kira"
      ],
      "enemyNames": [
        "Comandante do Relé",
        "Fornalha Blindada",
        "Sentinela Orbital"
      ],
      "scale": 1.2,
      "reward": "pulse",
      "tip": "Equilibre dano concentrado e combos elementais para furar os escudos técnicos."
    },
    {
      "id": "forge-heart",
      "chapter": "forge",
      "arena": "forge",
      "name": "09 · O último juramento",
      "location": "ÚLTIMA FORNALHA · NÚCLEO · CHEFE FINAL",
      "boss": true,
      "story": "O Arconte da Fornalha acredita que aprisionar as ressonâncias impede outra queda. Vença a guarda e devolva a luz ao Farol!",
      "dialogue": [
        {
          "hero": "veyra",
          "text": "Reconheço essa corrente. A Fornalha guarda ressonâncias que nunca foram dela."
        },
        {
          "hero": "vesper",
          "text": "Eu carreguei essas correntes tempo demais. Hoje o Farol volta a ser livre."
        },
        {
          "hero": "auren",
          "text": "Por todos os distritos: ergam suas armas para o último juramento!"
        }
      ],
      "ending": "As ressonâncias retornam ao Farol. Vesper quebra a última corrente — e a cidade volta a escolher seu próprio futuro. Fim da Campanha!",
      "enemies": [
        "rhazen",
        "noct",
        "solen"
      ],
      "enemyNames": [
        "Arconte da Fornalha",
        "Executor do Eclipse",
        "Guardião do Núcleo"
      ],
      "scale": 1.28,
      "reward": "crit",
      "field": {
        "name": "Núcleo Superaquecido",
        "basicEnergyBonus": 10
      },
      "tip": "Chefe Final: aos 50% de HP o Arconte ativa Núcleo Exposto e libera uma onda de calor! Guarde cura e Ressonância de Trio.",
      "bossPhase": {
        "slot": 0,
        "name": "Núcleo Exposto",
        "ratio": 0.5
      }
    }
  ],
  "GEMS": [
    {
      "id": "ember",
      "name": "Rubi da Chama",
      "stat": "attack",
      "pct": 0.06,
      "color": "#ff7a59",
      "desc": "+6% de Ataque"
    },
    {
      "id": "sap",
      "name": "Esmeralda Vital",
      "stat": "hp",
      "pct": 0.08,
      "color": "#6ee684",
      "desc": "+8% de Vida Máxima"
    },
    {
      "id": "pulse",
      "name": "Safira do Pulso",
      "stat": "energy",
      "flat": 12,
      "color": "#5ccbff",
      "desc": "+12 Energia Inicial"
    },
    {
      "id": "crit",
      "name": "Ametista Crítica",
      "stat": "crit",
      "pct": 0.08,
      "color": "#c98cff",
      "desc": "+8% Chance de Crítico"
    }
  ],
  "DEFAULT_TEAM": [
    "veyra",
    "axion",
    "sylva"
  ],
  "DEFAULT_RIVAL": [
    "vesper",
    "rhazen",
    "saira"
  ]
};
  DATA.CLASS_BY_ID = Object.fromEntries(DATA.CLASSES.map((c, i) => [c.id, {
    ...c,
    index: i,
    strongAgainst: DATA.CLASSES[(i + 1) % DATA.CLASSES.length].id,
    weakAgainst: DATA.CLASSES[(i + DATA.CLASSES.length - 1) % DATA.CLASSES.length].id,
  }]));
  DATA.HERO_BY_ID = Object.fromEntries(DATA.HEROES.map((h) => [h.id, h]));
  DATA.MISSION_BY_ID = Object.fromEntries(DATA.MISSIONS.map((m) => [m.id, m]));
  DATA.GEM_BY_ID = Object.fromEntries(DATA.GEMS.map((g) => [g.id, g]));
  return DATA;
});
