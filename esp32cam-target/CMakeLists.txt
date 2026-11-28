cmake_minimum_required(VERSION 3.16)

set(ESP32CAM_WIFI_SSID "" CACHE STRING "Default WiFi SSID baked into firmware")
set(ESP32CAM_WIFI_PASS "" CACHE STRING "Default WiFi password baked into firmware")
set(ESP32CAM_API_TOKEN "" CACHE STRING "Default HTTP API token baked into firmware")

include($ENV{IDF_PATH}/tools/cmake/project.cmake)
project(ovmux)
