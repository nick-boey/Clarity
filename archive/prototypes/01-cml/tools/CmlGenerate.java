// Calls one of Context Mapper's own generators on a CML file.
//
//   CmlGenerate plantuml|context-map|generic <input.cml> <outputDir> [<template.ftl> <outputFile>]
//
// The stock `cm generate` of release 6.12.0 fails on any file that uses `import` ("resolve against
// non-hierarchical or relative base"), because it loads the file by a relative URI. This does the
// same work but loads the file by an absolute file: URI, so that imports resolve.

import java.io.File;

import org.contextmapper.dsl.ContextMappingDSLStandaloneSetup;
import org.contextmapper.dsl.generator.ContextMapGenerator;
import org.contextmapper.dsl.generator.GenericContentGenerator;
import org.contextmapper.dsl.generator.PlantUMLGenerator;
import org.contextmapper.dsl.standalone.FileSystemHelper;
import org.eclipse.emf.common.util.URI;
import org.eclipse.emf.ecore.resource.Resource;
import org.eclipse.emf.ecore.util.EcoreUtil;
import org.eclipse.xtext.generator.GeneratorContext;
import org.eclipse.xtext.generator.IGenerator2;
import org.eclipse.xtext.resource.XtextResourceSet;

import com.google.inject.Injector;

public class CmlGenerate {
  public static void main(String[] args) throws Exception {
    org.apache.log4j.Logger.getRootLogger().setLevel(org.apache.log4j.Level.ERROR);
    org.apache.log4j.Logger.getLogger("org.eclipse.xtext").setLevel(org.apache.log4j.Level.ERROR);
    String kind = args[0];
    Injector injector = new ContextMappingDSLStandaloneSetup().createInjectorAndDoEMFRegistration();
    XtextResourceSet set = injector.getInstance(XtextResourceSet.class);
    Resource resource = set.getResource(URI.createFileURI(new File(args[1]).getAbsolutePath()), true);
    EcoreUtil.resolveAll(set);

    IGenerator2 generator;
    if (kind.equals("plantuml")) generator = new PlantUMLGenerator();
    else if (kind.equals("context-map")) generator = new ContextMapGenerator();
    else if (kind.equals("generic")) {
      GenericContentGenerator generic = new GenericContentGenerator();
      generic.setFreemarkerTemplateFile(new File(args[3]));
      generic.setTargetFileName(args[4]);
      generator = generic;
    } else throw new IllegalArgumentException("Unknown generator " + kind);
    generator.doGenerate(resource, FileSystemHelper.getFileSystemAccess(new File(args[2]).getAbsolutePath()), new GeneratorContext());
  }
}
