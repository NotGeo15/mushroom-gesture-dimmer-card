## Mushroom Gesture Dimmer

Hold and swipe on a card to dim lights via gestures.

### Install (HACS)

Add this repository to HACS then install.
HACS will add the resource automatically, or add it manually as:
`/hacsfiles/mushroom-gesture-dimmer/mushroom-gesture-dimmer.js`

### Usage

```yaml
type: custom:mushroom-gesture-dimmer
entity: light.living_room
control_entities:
  - light.wled_1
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
  show_brightness_control: false
  show_color_control: false
  show_color_temp_control: false
```
