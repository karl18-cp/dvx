# DVX Pets

Active agents, team leaders and admins can open **Mini-Games → DVX Pets**.
Each account can adopt one pet. The species stays fixed, but the owner can rename the pet and change its outfit and room.

## Appointment coins

In Performance Management, record one monthly KPI named **Appointments**, **Appointments Set** or **Appointments Booked**. Enter a nonnegative whole number of up to six digits in **Actual**. Use plain digits without commas, percent signs or units. Leave the existing review and acknowledgement workflow in place.

For example, a target of 20 and an actual count of 12 earns 120 coins when the review is finalized and the employee claims the reward in Pets. The target and rating do not affect coins. The game ignores draft, future, unrelated and duplicate appointment rows. It never reads recruitment interviews. All eligible prior months are included. Once a month has been claimed, later edits do not create a second payment.

Players can separately claim 5 coins each Manila calendar day, even with zero appointments. Both reward amounts and store prices are configured in `config/pets.php`. Keep catalog item IDs stable because saves refer to them.

## Room and village

- Choose **Nap** or tap the bed to walk over, hop in and sleep. When the bed is stored, the pet tries the tent, sofa, chair and rugs in order, then the floor. **Wake** cancels a nap even while the pet is walking.
- Tap seats, rugs, the tent, fern, flowers, snack bowl, piano or aquarium at home for a short interaction. Furniture taps do not spend coins or use daily actions. Tap the red food bowl or blue water bowl to serve your pet. The shop snack bowl replaces the starter food bowl and can be repositioned.

- In the home room, tap the free ball or drag and release it to play fetch. Keyboard users can focus the ball and press Enter or Space. Choose a design in **Store → Balls** to change the ball at home and in the park. Running and fetch pause when the pet sleeps. Playing fetch does not spend coins or affect daily rewards.

- Tap or stroke a pet with a finger or mouse, or focus it and press Enter or Space. Both pets respond during a visit. Petting is unlimited, does not wake a sleeping pet and does not change rewards.
- Admins can use every store item for free. This access follows the admin role and leaves purchased items and coins intact. Agents and team leaders use coins.
- Click an item picture to preview. Buying also equips it. Remove and re-equip owned items for free. Use **Move**, then tap the wall or floor to place decorations.
- Feeding, giving water, playing and visiting each earn one bond point per Manila day. Pets grow at 10 and 30 bond points.
- Food and water start at 60%. A serving restores up to 40 percentage points. Each button locks independently at 90% and alerts appear at 25% or below. During visible, awake play, food drops one point per minute and water one point every 45 seconds. Naps, calls and time away pause both meters. Empty meters never remove progress.
- Homes are private by default. Sharing displays the owner's name, pet and equipped items to other eligible employees. Visitors can play with the pet without modifying its owner's save. Visits do not require both players to be online.

## Clover Park

Use **Visit park** to bring your pet to the shared playground. Joining shows your name, pet and worn accessories to other active visitors, even when your home is private. Tap the lawn to walk, or choose the slide, swing or trampoline. Pets stay at the chosen spot until you select **Explore**, pick a ride or move again. Select another visitor on the lawn or in the roster to wave, send a heart or pass a ball. These activities do not affect balances or daily rewards.

The park synchronizes about every 6 seconds with other visitors and every 12 seconds when you're alone. Pet care synchronizes about every 2 minutes while the page is visible and the pet is awake. Each pet has one active visit. Going home, hiding the tab or receiving a call ends the visit. When the tab becomes visible again it rejoins, unless a call closed the park. Disconnected visitors disappear after 45 seconds without updates. No additional server process is required.

## Deployment

Include the PHP changes, pet configuration, migrations, public SVG and compiled frontend assets in the same release. Run `npm run build` with PHP available for Wayfinder, then apply the `create_village_pets_table`, `create_pet_park_visits_table` and `add_care_to_village_pets` migrations in order before activating the release. Rebuild Laravel's cached configuration and routes if enabled. Follow the existing GoDaddy staged-release procedure. Keep the live environment and data in place.

For movement and animation tests, run `node --experimental-strip-types --test tests/Frontend/pet-movement.test.mjs` with Node 22.15+ or 24+. For server regression tests, run `php vendor/bin/phpunit tests/Feature/PetTest.php tests/Feature/PetParkTest.php tests/Feature/MiniGameTest.php` with the repository's isolated test configuration.
