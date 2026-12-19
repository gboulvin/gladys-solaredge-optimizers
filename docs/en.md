# SolarEdge Optimizers

Per-optimizer SolarEdge data: power, voltage, current and energy of each solar panel.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **SolarEdge Optimizers** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Open the **Configuration** tab and fill in:

- **Site ID**: the number in the URL of your [SolarEdge monitoring portal](https://monitoring.solaredge.com) site;
- **Portal login** and **password**: the ones you use on that portal;
- **Refresh interval**: how often each optimizer is read (5 minutes minimum, 15 by default: the portal itself refreshes about every 15 minutes).

Use **Test the connection** to check the login: it reports how many optimizers were found. The integration reads the monitoring portal (cloud) like the Home Assistant integration it reproduces: it is not the official SolarEdge API, which has no per-optimizer data.

## Usage

Open the discovery screen of the integration: one device is offered per optimizer (per solar panel), with **power** (W), **panel voltage** and **optimizer voltage** (V), **current** (A) and **lifetime energy** (kWh). Add them to your dashboards and use them in scenes. An optimizer without any measurement for over an hour is considered offline: its live values read 0, like in Home Assistant.

## Scenes and dashboards

- **Trigger** _Optimizer offline_: fired once when an optimizer stops reporting for over an hour (filter on one optimizer; variables: name, serial number, last measurement).
- **Action** _Refresh the optimizers_: reads every optimizer now (outputs: optimizers found, updated, failed).
- **Widget** _Solar production_: total power, optimizers online, best panel, and a refresh button.

## Help

Question or problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/gboulvin/gladys-solaredge-optimizers/issues).
