set(OVMUX_ROOT "${CMAKE_CURRENT_LIST_DIR}/../..")
cmake_path(ABSOLUTE_PATH OVMUX_ROOT NORMALIZE)

set(NATIVE_SRCS
    "${OVMUX_ROOT}/native/esp32cam_camera.cpp"
    "${OVMUX_ROOT}/native/esp32cam_audio.cpp"
    "${OVMUX_ROOT}/native/esp32cam_sdcard.cpp"
    "${OVMUX_ROOT}/native/esp32cam_http.cpp"
    "${OVMUX_ROOT}/native/esp32cam_bridge.cpp"
)

idf_component_register(
    SRCS
        "main.cpp"
        "gea_shims.cpp"
        "generated/index.cpp"
        ${NATIVE_SRCS}
    INCLUDE_DIRS
        "generated"
        "${OVMUX_ROOT}/native"
        "${OVMUX_ROOT}/node_modules/@geastack/core/include"
        "${OVMUX_ROOT}/node_modules/@geastack/core"
        "${OVMUX_ROOT}/node_modules/@geastack/host/include"
        "${OVMUX_ROOT}/node_modules/@geastack/host"
        "${OVMUX_ROOT}/node_modules/@geastack/engine"
        "${OVMUX_ROOT}/node_modules/@geastack/engine/ui"
        "${OVMUX_ROOT}/node_modules/@geastack/elements"
        "${OVMUX_ROOT}/node_modules/@geastack/elements/ui"
        "${OVMUX_ROOT}/node_modules/@geastack/geaos"
    REQUIRES
        driver
        esp_adc
        esp_event
        esp_http_server
        esp_netif
        esp_psram
        esp_ringbuf
        esp_timer
        esp_wifi
        fatfs
        cjson
        lwip
        nvs_flash
        sdmmc
        esp32-camera
)

target_compile_definitions(${COMPONENT_LIB} PRIVATE
    GEA_EMBEDDED_NO_DISPLAY=1
    GEA_EMBEDDED_CPP_BOARD=1
    GEA_RUNTIME_SINGLE_THREADED=1
    GEA_CPP_ENABLE_REGEX=0
    GEA_CPP_USE_TO_CHARS_DOUBLE=0
    ESP32CAM_MODEL_AI_THINKER=1
    ESP32CAM_AUDIO_ADC_CHANNEL=5
    ESP32CAM_AUDIO_SAMPLE_RATE=16000
    ESP32CAM_SD_1BIT_MODE=1
)

if(ESP32CAM_WIFI_SSID)
    target_compile_definitions(${COMPONENT_LIB} PRIVATE
        ESP32CAM_DEFAULT_WIFI_SSID="${ESP32CAM_WIFI_SSID}"
    )
endif()

if(ESP32CAM_WIFI_PASS)
    target_compile_definitions(${COMPONENT_LIB} PRIVATE
        ESP32CAM_DEFAULT_WIFI_PASS="${ESP32CAM_WIFI_PASS}"
    )
endif()

if(ESP32CAM_API_TOKEN)
    target_compile_definitions(${COMPONENT_LIB} PRIVATE
        ESP32CAM_DEFAULT_API_TOKEN="${ESP32CAM_API_TOKEN}"
    )
endif()

target_compile_options(${COMPONENT_LIB} PRIVATE
    -mtext-section-literals
    -Wno-unused-variable
    -Wno-unused-but-set-variable
    -Wno-unused-function
    -Wno-unused-parameter
    -Wno-return-type
    -Wno-missing-field-initializers
    -Wno-type-limits
    -Wno-maybe-uninitialized
    -Wno-implicit-fallthrough
    -Wno-misleading-indentation
    -Wno-clobbered
)
