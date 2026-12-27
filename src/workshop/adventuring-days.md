# What 75,000 adventuring days taught me about D&D

By Scott Cohen · 27 December 2026

I built a machine to find out whether I’d broken Dungeons & Dragons. It told me to pick up my friends.

![Every fight, drawn as one line each, in six petals by level. Red curls are lost fights and gold sparks are friends getting each other back up.](every-fight.jpg)

## Why I built it

I wrote seven new classes for Euphonia, my D&D setting, and I’m not much good at min-maxing. So I had a question I couldn’t answer by reading my own rules: is any of this broken?

My answer got out of hand. With Claude, I built an engine that plays D&D by the 2024 rules. It sends out a party, usually of four, for a full day: six fights and two short rests. It writes down who did what, who fell and who got back up. Then it does it again.

So far it has played **75,630 different days and 311,503 fights**, about 1.9 million rounds of combat.

I’m not the first to try this. Somebody else recently ran [316,800 duels](https://www.enworld.org/posts/10019288/) to see which class wins one on one. That’s a good question, but it isn’t the one my table asks. I wanted to know what happens to four people who are tired, hurt and on their fifth fight.

## Pick your friend up

This is the big one, and I wasn’t looking for it.

Take the hard days, from level 5 up, and look only at fights where there was exactly one fall in the first two rounds, starting in round one. If somebody got that person up within a round, the party lost 4% of those fights. If nobody did, it lost 17%.

With two falls that early, it was 11% against 52%.

That isn’t a fair comparison yet. A nastier fight drops people and keeps their friends too busy to help. So I tried to break it. I compared only parties that met the *same monsters*, in the same fight of the same day, and had the same kind of character fall at about the same time.

The gap shrank, but it didn’t go away. The parties that got their friend up lost 1.4% of those fights. The parties that didn’t lost 5.5%, about four times as many.

I still can’t call it proof, because some parties are better at everything. But if you’re wondering whether to finish off the ogre or go and get Dave, go and get Dave.

## Don’t fall first

When the first fall came in round one, the party lost the fight more than a quarter of the time. When it came in round five, about one time in twenty.

Most fights that go wrong go wrong early. Being careful is worth the most before anybody feels like being careful.

## One big monster can be worse than a crowd

At levels 11 and 17, on hard days, parties lost about 14% of their fights against a single monster. Against two or more, they lost about 3%. At level 5 there was no real difference.

It matters a great deal which monster, though. At level 11, an adult green dragon beat the party more than one time in four. A purple worm did it about once in 200.

The dangerous ones at level 11 were the dragons and the mummy lord, and they all have Legendary Actions. The purple worm and the ice devil don’t, and they were easy. My guess is that acting between your turns is what makes one monster frightening. At level 17 the pattern was messier: the pit fiend has no Legendary Actions and was plenty dangerous.

## The sixth fight is the one that gets you

On hard days at levels 11 and 17, about half of the days that ended badly ended in the last fight of the day.

If you run games, that’s a dial. A party that looks unbeatable at breakfast is a different party by dinner.

## Most of it is the dice

I wanted to know what decides whether a hard day ends well: the monsters, the party or the dice. So I sent 55 different parties through the same 60 days at level 11.

- **The monsters** account for about a sixth of it.
- **Who’s in the party** accounts for about a tenth.
- **The other three quarters** is the dice, along with how that party happened to match up with that day.

The party does matter over a long campaign. Most of them lost somewhere between 3% and 29% of those days, and that’s a wide gap. But on any one day, the dice have more to say than your character sheets do. Bring the character you want to play.

## Level 3 is the dangerous one

These are ordinary days, built to the book’s own budget. The engine lost 14% of them at level 3 and 3% at level 5. At level 11, it lost 2 days out of 4,454.

What killed people at level 3 wasn’t dragons. Bandits and stirges were high on the list, and so were birds.

## Some classes want you to learn them

I had the engine play each class two ways. The **beginner** picks a foe at random, keeps hitting it and never uses a Reaction. The **sensible player** knows what’s on the sheet and uses it. The rest of the party stayed the same. These are hard days at level 11, 120 for each.

| Class | Days lost, beginner | Days lost, sensible player |
| --- | --- | --- |
| Barbarian | 57% | 13% |
| Monk | 46% | 9% |
| Sorcerer | 32% | 10% |
| Wizard | 25% | 10% |
| Fighter | 20% | 10% |
| Cleric | 14% | 10% |
| Paladin | 13% | 13% |
| Druid | 12% | 8% |
| Rogue | 11% | 10% |
| Bard | 8% | 9% |
| Warlock | 8% | 0% |
| Ranger | 4% | 3% |

The Monk and the Barbarian change completely when you know what you’re doing. The Bard, the Ranger and the Paladin hardly notice.

Then I tried an **expert**, who thinks every turn through five times. It hardly helped. Over all twenty classes I tested at level 11, the expert saved 58 days in 800 and spoiled 40. You don’t need to be brilliant. You need to read your sheet.

## Some turns are the same turn

I also counted how often a character’s turn repeated the one before it. At level 11, the Rogue’s did about 80% of the time and the Fighter’s about 60%.

That’s no insult to Rogues. The engine can’t see where you moved, whom you chose or what you said when you did it. But it changed how I design. My own most varied classes repeat themselves less than 20% of the time, and I’m adding something to the one that repeats most.

## What the machine got wrong

For a few hours, the engine told me that one of my classes, the Courtier, was nearly unplayable for a beginner. I almost started fixing her.

Then we found out that the engine had left her dagger at home. She was standing in fights with nothing to throw, waiting for somebody to walk up to her. It had also forgotten that she could heal. With that put right, she turned out to be an ordinary class.

The arithmetic was never the problem. The machine was wrong about *people*: what they carry, and what they’d obviously do. I’ve come away with a rule. When a number surprises you, suspect the machine first.

## What it can’t tell you

- **It’s a model.** It keeps rough distances and has no map. Nobody runs away, parleys or tips a brazier over unless a rule says so.
- **“Hard days” are hard.** They have twice the monsters the book suggests. Most of these patterns would be too faint to see on ordinary ones.
- **Many of the days share the same monsters,** so I have fewer truly separate days than the totals suggest. I allowed for that. Give the smaller percentages here a point or two either way, and the larger ones three to seven. The class table is rougher, because each figure comes from only 120 days.
- **I threw out about 30,000 days** from everything but the totals and the picture. They were special experiments, or had a mistake in them like the dagger.
- **It doesn’t know what’s fun.** It knows who wins.

## The picture

I wanted to see all of it at once, so I drew it. Every line is a fight, and they all start in the middle. Each ring is a round. A bend is somebody falling. A pale line went home, and a red curl didn’t.

The gold in the middle surprised me. Each spark is a moment when somebody stopped fighting and got a friend back on their feet. There are more than 82,000 of them.

I built the thing to measure damage. That’s what it found.

---

*Euphonia is a free setting for fifth edition, set in 1668. You can read it, and build a character, at [perceptualmechanics.com/euphonia](https://perceptualmechanics.com/euphonia/).*

*Euphonia is an independent work, and isn’t affiliated with or endorsed by Wizards of the Coast.*
