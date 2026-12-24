# Lista de sprites: The Last Village

Esta lista diz quais imagens gerar para substituir os desenhos feitos em código. Os tamanhos e as orientações já batem com o que o jogo usa hoje, então a troca no código é direta.

---

## Regras para todas as imagens

| Regra | Valor |
|---|---|
| Formato | **PNG com fundo transparente** |
| Tamanho do arquivo | o **dobro** do "tamanho no jogo" de cada tabela. A tela retina usa 2×. Dica: gere maior (4×) e reduza. |
| Luz | sempre vindo do **canto superior esquerdo** |
| Contorno | marrom bem escuro `#2e1d10`, grosso e consistente |
| Sombra no chão | **não desenhe**: o jogo já desenha as sombras |
| Texto | nenhum texto dentro das imagens |
| Centralização | o objeto **centralizado** no quadro, com uma pequena margem |

### Vista e direção (o mais importante)
- **Personagens, inimigos, torres, torretas e projéteis:** vistos **de cima** (top-down), **virados para a DIREITA** (→). O jogo gira essas imagens para mirar.
- **Casa (núcleo) e forja:** vistas **de frente, levemente de cima** (3/4), sem girar.
- **Chão, árvores e objetos do cenário:** vistos de cima.

### Estilo (texto para colar no gerador de imagens)
Os geradores costumam responder melhor em inglês:

```
cozy storybook diorama game sprite, hand-painted, soft shading,
light from top-left, thick dark brown outline (#2e1d10),
warm limited palette, clean readable silhouette, centered,
transparent background, no text, no cast shadow, no ground
```

Acrescente no fim do texto a vista: `top-down view, facing right` ou `3/4 front view`.

**Dica de consistência:** gere primeiro o personagem e a casa. Depois use essas imagens como referência ou mantenha a mesma *seed* para todo o resto. Assim tudo parece do mesmo jogo.

### Paleta atual do jogo (para manter a identidade)
| Uso | Cor |
|---|---|
| Contorno | `#2e1d10` |
| Ouro / destaque | `#ffd34d`, `#e0a420` |
| Pedra | `#cbc4b6`, `#a8a296`, `#77715f` |
| Madeira | `#bd8a55`, `#9a6a3c`, `#5e3d20` |
| Telhado | `#c4543c`, `#913628` |
| Reboco da casa | `#eedcb3` |
| Herói (azul) | `#79b9f2`, `#3d8bd9`, `#14304f` |
| Inimigo rápido (vermelho) | `#f37a5f`, `#d9483b`, `#5a1610` |
| Inimigo forte (roxo) | `#b072d4`, `#8a43b0`, `#2e0f42` |
| Grama | `#5a8c41`, `#4a7936` |
| Terra | `#caab78`, `#b39562` |

---

## 1. Essenciais (maior impacto)

### Personagens e inimigos: vista de cima, virados para a direita

| Arquivo | Tamanho no jogo | Arquivo (2×) | Descrição |
|---|---|---|---|
| `units/player_body.png` | 64×64 | 128×128 | Herói visto de cima: corpo de túnica azul, ombreiras, cabeça com cabelo castanho e capa azul-escura para trás (lado esquerdo). **Sem arma** (é separada). |
| `units/weapon_lv1.png` | 32×12 | 64×24 | Arma simples escura (mosquete ou besta de mão) apontando para a direita. O ponto de giro é a **ponta esquerda**. |
| `units/weapon_lv3.png` | 32×12 | 64×24 | A mesma arma com detalhes dourados. |
| `units/weapon_lv5.png` | 32×12 | 64×24 | A mesma arma mais imponente, com ponta incandescente laranja. |
| `units/runner_walk.png` | 48×48 por quadro | **folha 384×96** (4 quadros lado a lado) | Monstrinho **vermelho, pequeno e rápido**: corpo redondo, orelhas pontudas para trás, olhos bravos. 4 quadros de caminhada. |
| `units/brute_walk.png` | 80×80 por quadro | **folha 640×160** (4 quadros) | Monstro **roxo, grande e lento**: corpo redondo e pesado, chifres curvos de marfim para a frente, presas e sobrancelhas bravas. 4 quadros de caminhada. |

### Construções: casa e forja de frente (3/4), torres de cima

| Arquivo | Tamanho no jogo | Arquivo (2×) | Descrição |
|---|---|---|---|
| `buildings/core_intact.png` | 128×144 | 256×288 | **Casa central (núcleo)**: base de pedra, paredes de reboco creme com vigas de madeira, telhado vermelho de telhas, porta em arco, 2 janelas acesas e bandeira azul no topo. O ponto de referência (centro lógico) fica em **x=64, y=96** do quadro do jogo. |
| `buildings/core_cracked.png` | 128×144 | 256×288 | A mesma casa com **rachaduras** nas paredes (vida abaixo de 66%). |
| `buildings/core_damaged.png` | 128×144 | 256×288 | **Muito danificada**: mais rachaduras e um buraco no telhado (abaixo de 40%). A fumaça e o fogo ficam por conta do jogo. |
| `buildings/core_ruined.png` | 128×144 | 256×288 | **Desabada** (tela de derrota): escombros e telhado caído. |
| `buildings/forge.png` | 112×96 | 224×192 | **Forja**: cabana de pedra, telhado de ardósia cinza-azulado, chaminé de tijolo à direita, abertura da fornalha à esquerda (escura, o fogo vem separado) e bigorna na frente. Centro lógico em **x=56, y=60**. |
| `buildings/tower_spot.png` | 64×64 | 128×128 | **Base de torre vazia**, vista de cima: laje octogonal de pedra com 4 estacas de madeira nos cantos. **Sem o "+"**, que o jogo desenha. |
| `buildings/tower_lv1_base.png` | 64×64 | 128×128 | **Torre nível 1**, de cima: plataforma quadrada de tábuas de madeira com 4 postes nos cantos. |
| `buildings/tower_lv2_base.png` | 64×64 | 128×128 | **Torre nível 2**, de cima: torre redonda de pedra com ameias em volta. |
| `buildings/tower_lv3_base.png` | 96×96 | 192×192 | **Torre nível 3**, de cima: torre redonda maior, de pedra clara, com anel dourado, ameias e uma bandeirinha azul. |

### Torretas: de cima, viradas para a direita, giram sobre a torre

| Arquivo | Tamanho no jogo | Arquivo (2×) | Descrição |
|---|---|---|---|
| `buildings/turret_lv1_crossbow.png` | 64×64 | 128×128 | Besta de madeira com um arqueiro de capacete visto de cima. O ponto de giro é o **centro**. |
| `buildings/turret_lv2_ballista.png` | 64×64 | 128×128 | Balista: arco grande e virote longo com ponta de metal. Giro no centro. |
| `buildings/turret_lv3_cannon.png` | 64×64 | 128×128 | Canhão de metal escuro com faixa dourada e um cristal azul-claro brilhante atrás. Giro no centro. |

### Ouro e chão

| Arquivo | Tamanho no jogo | Arquivo (2×) | Descrição |
|---|---|---|---|
| `items/coin.png` | 16×16 | 32×32 | Moeda de ouro brilhante com borda em relevo. |
| `world/grass_tile.png` | 256×256 | 512×512 | Textura de grama **repetível sem emenda** (seamless), discreta e sem flores. |
| `world/dirt_tile.png` | 256×256 | 512×512 | Textura de terra batida **seamless**, para o chão da vila e as estradas. |
| `world/cobble_tile.png` | 128×128 | 256×256 | Textura de paralelepípedos **seamless**, para a praça em volta da casa. |
| `world/tree_canopy_1.png` … `_4.png` | 88×88 | 176×176 | **4 variações** de copa de árvore vista de cima: verde em tons, cheia e arredondada. **Sem tronco e sem sombra.** |

---

## 2. Recomendados (dão vida ao mundo)

| Arquivo | Tamanho no jogo | Arquivo (2×) | Descrição |
|---|---|---|---|
| `units/projectile_arrow.png` | 32×16 | 64×32 | Flecha da torre nível 1, virada para a direita. |
| `units/projectile_bolt.png` | 32×16 | 64×32 | Virote grosso da balista (nível 2), virado para a direita. |
| `units/projectile_cannonball.png` | 16×16 | 32×32 | Bala de canhão (nível 3). |
| `units/projectile_player.png` | 16×16 | 32×32 | Tiro do herói: bolinha de energia amarelada brilhante. |
| `buildings/forge_fire.png` | 28×24 por quadro | **folha 224×48** (4 quadros) | Fogo animado da fornalha. |
| `world/palisade_post.png` | 16×16 | 32×32 | Estaca da cerca vista de cima: tronco cortado redondo. |
| `world/gate_post.png` | 24×24 | 48×48 | Poste grosso do portão, de cima, com cinta de metal. |
| `world/torch_flame.png` | 12×18 por quadro | **folha 96×36** (4 quadros) | Chama de tocha animada. |
| `world/bush_1.png`, `_2.png` | 48×40 | 96×80 | Arbustos vistos de cima. |
| `world/rock_1.png` … `_3.png` | 32×26 | 64×52 | Pedras do campo. |
| `world/flowers_1.png`, `_2.png` | 32×24 | 64×48 | Tufos de flores pequenas. |
| `world/barrel.png` | 20×20 | 40×40 | Barril visto de cima. |
| `world/crate.png` | 20×20 | 40×40 | Caixote de madeira visto de cima. |
| `world/haystack.png` | 44×32 | 88×64 | Monte de feno. |

---

## 3. Opcionais (o jogo já faz bem em código)

| Arquivo | Tamanho no jogo | Arquivo (2×) | Descrição |
|---|---|---|---|
| `fx/explosion.png` | 64×64 por quadro | **folha 768×128** (6 quadros) | Pequena explosão para a bala de canhão. |
| `fx/muzzle_flash.png` | 32×16 | 64×32 | Clarão do tiro, virado para a direita. |
| `fx/smoke_puff.png` | 32×32 | 64×64 | Nuvem de fumaça macia. |
| `items/coin_spin.png` | 16×16 por quadro | **folha 192×32** (6 quadros) | Moeda girando. |
| `ui/icon_skull.png`, `icon_house.png`, `icon_hammer.png`, `icon_sun.png`, `icon_moon.png`, `icon_star.png` | 32×32 | 64×64 | Ícones do HUD. |
| `ui/crest.png` | 128×128 | 256×256 | Brasão do menu: escudo azul com uma casinha. |
| `ui/logo.png` | 512×160 | 1024×320 | Logotipo "The Last Village". Geradores costumam errar letras: confira a grafia. |

---

## Estrutura de pastas

Salve as imagens assim, com estes nomes, para a integração ser direta:

```
assets/
  sprites/
    units/      player_body, weapon_lv*, runner_walk, brute_walk, projectile_*
    buildings/  core_*, forge, forge_fire, tower_*, turret_*
    items/      coin, coin_spin
    world/      *_tile, tree_canopy_*, bush_*, rock_*, flowers_*, palisade_post,
                gate_post, torch_flame, barrel, crate, haystack
    fx/         explosion, muzzle_flash, smoke_puff
    ui/         icon_*, crest, logo
```

## Folhas de animação (spritesheets)
- Quadros **lado a lado na horizontal**, todos do mesmo tamanho, sem espaço entre eles.
- O personagem fica na **mesma posição** em todos os quadros, só o movimento muda.

## Total
- **Essenciais:** 26 imagens. Com elas o jogo já muda de patamar.
- **Recomendados:** 18 imagens.
- **Opcionais:** 12 imagens.
