import { Module } from "@medusajs/framework/utils"
import AutomatioModuleService from "./service"

export const AUTOMATIO_MODULE = "automatio"

export default Module(AUTOMATIO_MODULE, { service: AutomatioModuleService })
