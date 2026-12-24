# Family Trivia

Brought to you by Christopher. A big-screen trivia game for the family, made to cast to the TV.

1,180 multiple choice questions. 100 each:

- Christmas movies (mostly Christmas Vacation)
- West Virginia history
- Name that movie
- 90s & 2000s country
- Math (the basics, plus some PEMDAS)
- Grade school science
- Classic TV
- Logos & slogans
- Finish the saying (Appalachian and plain old ones)

States & capitals has 140: 50 where the map lights up a state and you name it, 50 capitals, and 40 odds and ends.

Plus 140 general trivia questions for adults, which stay out of "Mix it all up".

Rounds are 5, 10, 20 or 60 questions. Questions nobody has seen come up first, and after that the ones that have been gone the longest. When phones join a race, they share what they've already been asked, so switching from the laptop to a phone doesn't start the questions over.

## Playing on the TV

Open it in Chrome, hit **Full screen** (or press `F`), and cast the tab or screen. Click answers with the mouse, or press `1`-`4` or `A`-`D`. `Enter` or the right arrow goes to the next question.

## Ways to play

After the password, pick one:

- **Big screen race**: the laptop or TV runs the race and everybody answers on their phone. It shows who's ahead, who won, and a running leaderboard across rounds.
- **Phones only**: no laptop. One phone starts the race and plays in it too.
- **One screen, shout it out**: no phones, one score for the room.

For the races, the screen shows a 4 digit code and a QR code. Everybody scans it (or opens the site and taps **Join with a code**), puts in a name, and gets the same questions. Ties go to the faster player. Players don't need the password, just the code.

Each phone is one player. Scanning or joining again puts you back in the same spot. If somebody joins with a name that's already in (like the same person in a different browser), it asks "Is that you?" Yes takes over the old spot, no asks for a different name.

The leaderboard counts wins first, then right answers. It's saved in the browser that runs the race, by name, until you open **Leaderboard** and tap **Clear the wins**. To wipe everything on that device (wins, seen questions, saved name), use **Clear all data** on the "How are we playing?" screen. Use the same name every round. The leader wears the crown.

After a round, **New category** or **Same category** keeps the same code and everybody who joined. Only **End game** closes it.

Keep the browser that started the game open the whole time. Phones connect through the free [PeerJS](https://peerjs.com) service, so it needs internet. House wifi works best.

## Password

The Start button asks for a password. It's in `bank/password.js`, so change it there. It keeps the family from starting early, not hackers out: anyone who digs through the code can read it.

## Changing questions

Questions are in `bank/`, one file per category. Each line is:

`["question", ["right answer", "wrong", "wrong", "wrong"], "funny line shown after"]`

The first answer is always the right one. The app shuffles them on screen. To use a new emoji in a picture puzzle, it also needs an entry in `bank/pics.js`. A line in the Christmas or TV file with just a title, like `"Home Alone",`, shows that title over every question under it until the next title. `"",` turns it off. Leave it off if the title gives away the answer.

Map questions end with `"map:WV"` (the state to light up).

The one-liners on the front page and the join screen are the `JOKES` and `LOBBY` lists in `index.html`. The leaderboard comments are `JABS` and `REIGN` in `party.js`.

## Hosting

GitHub Pages: Settings > Pages > Deploy from a branch > main. Works offline after the first load.

Picture puzzle art is [Twemoji](https://github.com/jdecked/twemoji), CC BY 4.0.
