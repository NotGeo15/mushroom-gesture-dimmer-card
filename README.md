## Mushroom Gesture Dimmer

Hold and swipe on a card to dim lights via gestures.

Showcase: https://imgur.com/a/home-assistant-press-drag-showcase-PyIlb7R

### Install (HACS)

Add this repository to HACS then install. Mushroom is required for this card to work.

### Usage

Entities listed under `control_entities` will be the only fixtures toggled when the icon is pressed.



**EXAMPLE:**
```yaml
type: custom:mushroom-gesture-dimmer
entity: light.living_room
control_entities:
  - light.wled_sofa
tap_action: more-info
hold_ms: 160
icon_zone_width: 84
height: 56
sensitivity: 1.1
throttle_ms: 300
card:
  type: custom:mushroom-light-card
  entity: light.living_room
  name: Living Room
  icon: mdi:sofa
```
